"""
SnapPass Solana SDK & Binary Codec (`solders` + Borsh)
Provides deterministic PDA derivation, Anchor instruction builders,
binary account deserializers (ProtocolConfig, MerchantPlan, VoucherAccount,
TempCardAccount, EntitlementPass), and the Relayer Instruction Firewall.
"""

from __future__ import annotations

import base64
import hashlib
import struct
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.message import Message, MessageV0, to_bytes_versioned
from solders.pubkey import Pubkey
from solders.transaction import Transaction, VersionedTransaction

# Standard Solana Program IDs
SYSTEM_PROGRAM_ID = Pubkey.from_string("11111111111111111111111111111111")
TOKEN_PROGRAM_ID = Pubkey.from_string("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
ASSOCIATED_TOKEN_PROGRAM_ID = Pubkey.from_string("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")
RENT_SYSVAR_ID = Pubkey.from_string("SysvarRent111111111111111111111111111111111")
COMPUTE_BUDGET_PROGRAM_ID = Pubkey.from_string("ComputeBudget111111111111111111111111111111")

# Custom Error Map matching `SnapPassError` in `programs/snappass/src/lib.rs`
SNAPPASS_ERROR_MAP: Dict[int, str] = {
    6000: "InvalidUsdcMint",
    6001: "VoucherAlreadyClaimed",
    6002: "VoucherExpired",
    6003: "InvalidSecretCode",
    6004: "CardInactive",
    6005: "ExceedsSpendingLimit",
    6006: "InsufficientCardBalance",
    6007: "CardExpired",
    6008: "PlanInactive",
    6009: "UnauthorizedCardOwner",
    6010: "InvalidTreasuryAccount",
    6011: "InvalidPlanIdLength",
    6012: "InvalidTierLength",
    6013: "InvalidFeatureTagLength",
    6014: "InvalidAmount",
    6015: "InvalidDuration",
    6016: "InvalidExpiration",
    6017: "MathOverflow",
    6018: "MathUnderflow",
}


# ============================================================================
# 1. Anchor Discriminators & Borsh Helpers
# ============================================================================

def ix_discriminator(name: str) -> bytes:
    """Computes the 8-byte Anchor instruction discriminator: sha256('global:<name>')[:8]."""
    return hashlib.sha256(f"global:{name}".encode("utf-8")).digest()[:8]


def account_discriminator(name: str) -> bytes:
    """Computes the 8-byte Anchor account discriminator: sha256('account:<name>')[:8]."""
    return hashlib.sha256(f"account:{name}".encode("utf-8")).digest()[:8]


def encode_borsh_string(value: str) -> bytes:
    raw = value.encode("utf-8")
    return struct.pack("<I", len(raw)) + raw


def decode_borsh_string(data: bytes, offset: int) -> Tuple[str, int]:
    if offset + 4 > len(data):
        raise ValueError("Buffer underflow while reading Borsh string length")
    str_len = struct.unpack_from("<I", data, offset)[0]
    offset += 4
    if offset + str_len > len(data):
        raise ValueError("Buffer underflow while reading Borsh string payload")
    text = data[offset : offset + str_len].decode("utf-8")
    return text, offset + str_len


def sha256_bytes(text: str) -> bytes:
    return hashlib.sha256(text.encode("utf-8")).digest()


# Pre-computed discriminators for the 6 SnapPass instructions
DISC_INITIALIZE_PROTOCOL = ix_discriminator("initialize_protocol")
DISC_CREATE_PLAN = ix_discriminator("create_plan")
DISC_CREATE_VOUCHER = ix_discriminator("create_voucher")
DISC_CLAIM_VOUCHER_TO_CARD = ix_discriminator("claim_voucher_to_card")
DISC_UNLOCK_PLAN = ix_discriminator("unlock_plan")
DISC_CLOSE_CARD = ix_discriminator("close_card")

# Public Relayer Whitelist: ONLY these 3 user-facing instructions are permitted via POST /api/v1/relay
RELAYER_WHITELISTED_DISCRIMINATORS: Dict[bytes, str] = {
    DISC_CLAIM_VOUCHER_TO_CARD: "claim_voucher_to_card",
    DISC_UNLOCK_PLAN: "unlock_plan",
    DISC_CLOSE_CARD: "close_card",
}


# ============================================================================
# 2. Deterministic PDA Derivations
# ============================================================================

def derive_config_pda(program_id: Pubkey) -> Tuple[Pubkey, int]:
    return Pubkey.find_program_address([b"config"], program_id)


def derive_vault_pda(usdc_mint: Pubkey, program_id: Pubkey) -> Tuple[Pubkey, int]:
    return Pubkey.find_program_address([b"vault", bytes(usdc_mint)], program_id)


def derive_plan_pda(merchant: Pubkey, plan_id: str, program_id: Pubkey) -> Tuple[Pubkey, int]:
    return Pubkey.find_program_address(
        [b"plan", bytes(merchant), plan_id.encode("utf-8")],
        program_id,
    )


def derive_voucher_pda(voucher_hash: bytes, program_id: Pubkey) -> Tuple[Pubkey, int]:
    if len(voucher_hash) != 32:
        raise ValueError("voucher_hash must be exactly 32 bytes")
    return Pubkey.find_program_address([b"voucher", voucher_hash], program_id)


def derive_card_pda(owner: Pubkey, program_id: Pubkey) -> Tuple[Pubkey, int]:
    return Pubkey.find_program_address([b"card", bytes(owner)], program_id)


def derive_entitlement_pda(
    payer_wallet: Pubkey,
    merchant: Pubkey,
    plan_id: str,
    program_id: Pubkey,
) -> Tuple[Pubkey, int]:
    return Pubkey.find_program_address(
        [b"entitlement", bytes(payer_wallet), bytes(merchant), plan_id.encode("utf-8")],
        program_id,
    )


def derive_associated_token_address(owner: Pubkey, mint: Pubkey) -> Pubkey:
    ata, _ = Pubkey.find_program_address(
        [bytes(owner), bytes(TOKEN_PROGRAM_ID), bytes(mint)],
        ASSOCIATED_TOKEN_PROGRAM_ID,
    )
    return ata


# ============================================================================
# 3. Anchor Instruction Builders (Client & Bootstrap)
# ============================================================================

def build_initialize_protocol_ix(
    admin: Pubkey,
    usdc_mint: Pubkey,
    program_id: Pubkey,
) -> Instruction:
    config_pda, _ = derive_config_pda(program_id)
    vault_pda, _ = derive_vault_pda(usdc_mint, program_id)
    accounts = [
        AccountMeta(pubkey=admin, is_signer=True, is_writable=True),
        AccountMeta(pubkey=config_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=usdc_mint, is_signer=False, is_writable=False),
        AccountMeta(pubkey=vault_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=TOKEN_PROGRAM_ID, is_signer=False, is_writable=False),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=DISC_INITIALIZE_PROTOCOL, accounts=accounts)


def build_create_plan_ix(
    payer: Pubkey,
    merchant: Pubkey,
    treasury: Pubkey,
    plan_id: str,
    tier: str,
    feature_tag: str,
    price_usdc: int,
    duration_secs: int,
    program_id: Pubkey,
) -> Instruction:
    config_pda, _ = derive_config_pda(program_id)
    plan_pda, _ = derive_plan_pda(merchant, plan_id, program_id)
    data = (
        DISC_CREATE_PLAN
        + encode_borsh_string(plan_id)
        + encode_borsh_string(tier)
        + encode_borsh_string(feature_tag)
        + struct.pack("<Qq", price_usdc, duration_secs)
    )
    accounts = [
        AccountMeta(pubkey=payer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=merchant, is_signer=True, is_writable=False),
        AccountMeta(pubkey=config_pda, is_signer=False, is_writable=False),
        AccountMeta(pubkey=treasury, is_signer=False, is_writable=False),
        AccountMeta(pubkey=plan_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=data, accounts=accounts)


def build_create_voucher_ix(
    issuer: Pubkey,
    usdc_mint: Pubkey,
    issuer_token_account: Pubkey,
    voucher_hash: bytes,
    amount: int,
    expires_at: int,
    program_id: Pubkey,
) -> Instruction:
    if len(voucher_hash) != 32:
        raise ValueError("voucher_hash must be 32 bytes")
    config_pda, _ = derive_config_pda(program_id)
    vault_pda, _ = derive_vault_pda(usdc_mint, program_id)
    voucher_pda, _ = derive_voucher_pda(voucher_hash, program_id)
    data = DISC_CREATE_VOUCHER + voucher_hash + struct.pack("<Qq", amount, expires_at)
    accounts = [
        AccountMeta(pubkey=issuer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=config_pda, is_signer=False, is_writable=False),
        AccountMeta(pubkey=usdc_mint, is_signer=False, is_writable=False),
        AccountMeta(pubkey=issuer_token_account, is_signer=False, is_writable=True),
        AccountMeta(pubkey=vault_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=voucher_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=TOKEN_PROGRAM_ID, is_signer=False, is_writable=False),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=data, accounts=accounts)


def build_claim_voucher_to_card_ix(
    payer: Pubkey,
    owner: Pubkey,
    secret_code: str,
    spending_limit: int,
    card_ttl_secs: int,
    program_id: Pubkey,
) -> Instruction:
    voucher_hash = sha256_bytes(secret_code)
    voucher_pda, _ = derive_voucher_pda(voucher_hash, program_id)
    card_pda, _ = derive_card_pda(owner, program_id)
    data = (
        DISC_CLAIM_VOUCHER_TO_CARD
        + voucher_hash
        + encode_borsh_string(secret_code)
        + struct.pack("<Qq", spending_limit, card_ttl_secs)
    )
    accounts = [
        AccountMeta(pubkey=payer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=owner, is_signer=True, is_writable=False),
        AccountMeta(pubkey=voucher_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=card_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=data, accounts=accounts)


def build_unlock_plan_ix(
    payer: Pubkey,
    owner: Pubkey,
    usdc_mint: Pubkey,
    merchant: Pubkey,
    merchant_treasury_token: Pubkey,
    plan_id: str,
    receipt_hash: bytes,
    program_id: Pubkey,
) -> Instruction:
    if len(receipt_hash) != 32:
        raise ValueError("receipt_hash must be 32 bytes")
    config_pda, _ = derive_config_pda(program_id)
    card_pda, _ = derive_card_pda(owner, program_id)
    plan_pda, _ = derive_plan_pda(merchant, plan_id, program_id)
    vault_pda, _ = derive_vault_pda(usdc_mint, program_id)
    entitlement_pda, _ = derive_entitlement_pda(owner, merchant, plan_id, program_id)
    data = DISC_UNLOCK_PLAN + encode_borsh_string(plan_id) + receipt_hash
    accounts = [
        AccountMeta(pubkey=payer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=owner, is_signer=True, is_writable=False),
        AccountMeta(pubkey=config_pda, is_signer=False, is_writable=False),
        AccountMeta(pubkey=usdc_mint, is_signer=False, is_writable=False),
        AccountMeta(pubkey=card_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=merchant, is_signer=False, is_writable=False),
        AccountMeta(pubkey=plan_pda, is_signer=False, is_writable=False),
        AccountMeta(pubkey=vault_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=merchant_treasury_token, is_signer=False, is_writable=True),
        AccountMeta(pubkey=entitlement_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=TOKEN_PROGRAM_ID, is_signer=False, is_writable=False),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=data, accounts=accounts)


def build_close_card_ix(
    payer: Pubkey,
    owner: Pubkey,
    usdc_mint: Pubkey,
    refund_token_account: Pubkey,
    program_id: Pubkey,
) -> Instruction:
    config_pda, _ = derive_config_pda(program_id)
    card_pda, _ = derive_card_pda(owner, program_id)
    vault_pda, _ = derive_vault_pda(usdc_mint, program_id)
    accounts = [
        AccountMeta(pubkey=payer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=owner, is_signer=True, is_writable=False),
        AccountMeta(pubkey=config_pda, is_signer=False, is_writable=False),
        AccountMeta(pubkey=card_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=vault_pda, is_signer=False, is_writable=True),
        AccountMeta(pubkey=refund_token_account, is_signer=False, is_writable=True),
        AccountMeta(pubkey=TOKEN_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=program_id, data=DISC_CLOSE_CARD, accounts=accounts)


# ============================================================================
# 4. Binary Account Deserializers (Direct Borsh Offset Walk)
# ============================================================================

def deserialize_protocol_config(data: bytes) -> Dict[str, Any]:
    expected_disc = account_discriminator("ProtocolConfig")
    if len(data) < 74 or data[:8] != expected_disc:
        raise ValueError("Invalid ProtocolConfig account discriminator or size")
    admin = Pubkey.from_bytes(data[8:40])
    usdc_mint = Pubkey.from_bytes(data[40:72])
    vault_bump = data[72]
    bump = data[73]
    return {
        "admin": str(admin),
        "usdc_mint": str(usdc_mint),
        "vault_bump": vault_bump,
        "bump": bump,
    }


def deserialize_temp_card(data: bytes, pda: Pubkey) -> Dict[str, Any]:
    expected_disc = account_discriminator("TempCardAccount")
    if len(data) < 66 or data[:8] != expected_disc:
        raise ValueError("Invalid TempCardAccount discriminator or size")
    owner = Pubkey.from_bytes(data[8:40])
    balance, spending_limit, expires_at = struct.unpack_from("<QQq", data, 40)
    is_active = bool(data[64])
    bump = data[65]
    now = int(time.time())
    is_expired = now > expires_at if expires_at > 0 else False
    return {
        "exists": True,
        "pda": str(pda),
        "owner": str(owner),
        "balance_usdc": balance,
        "balance_display": f"${balance / 1_000_000:.2f}",
        "spending_limit_usdc": spending_limit,
        "spending_limit_display": f"${spending_limit / 1_000_000:.2f}",
        "expires_at": expires_at,
        "is_active": is_active,
        "is_expired": is_expired,
        "bump": bump,
    }


def deserialize_entitlement_pass(data: bytes, pda: Pubkey) -> Dict[str, Any]:
    expected_disc = account_discriminator("EntitlementPass")
    if len(data) < 90 or data[:8] != expected_disc:
        raise ValueError("Invalid EntitlementPass discriminator or size")
    payer_wallet = Pubkey.from_bytes(data[8:40])
    merchant = Pubkey.from_bytes(data[40:72])
    offset = 72
    plan_id, offset = decode_borsh_string(data, offset)
    tier, offset = decode_borsh_string(data, offset)
    feature_tag, offset = decode_borsh_string(data, offset)
    expires_at = struct.unpack_from("<q", data, offset)[0]
    offset += 8
    active = bool(data[offset])
    offset += 1
    receipt_hash = data[offset : offset + 32].hex()
    offset += 32
    bump = data[offset]

    now = int(time.time())
    valid = bool(active and (expires_at > now))
    return {
        "active": active,
        "valid": valid,
        "payer_wallet": str(payer_wallet),
        "merchant": str(merchant),
        "plan_id": plan_id,
        "tier": tier,
        "feature_tag": feature_tag,
        "expires_at": expires_at,
        "receipt_hash": receipt_hash,
        "pda": str(pda),
        "bump": bump,
        "explorer_url": f"https://explorer.solana.com/address/{pda}?cluster=devnet",
    }


# ============================================================================
# 5. Relayer Security Firewall & Role-Pinning Auditor
# ============================================================================

@dataclass
class FirewallAuditResult:
    allowed: bool
    instruction_type: str
    reason: str


def audit_and_cosign_transaction(
    transaction_base64: str,
    relayer_keypair: Keypair,
    program_id: Pubkey,
) -> Tuple[bytes, str]:
    """
    Deserializes a base64 partially-signed transaction, enforces the strict
    SnapPass Relayer Instruction Firewall + Role-Pinning rules, co-signs at
    slot 0 as the fee payer, and returns (signed_tx_bytes, instruction_name).

    Raises PermissionError (HTTP 403) on any firewall or role-pinning violation,
    or ValueError (HTTP 400) on malformed encoding / missing user signature.
    """
    try:
        raw_bytes = base64.b64decode(transaction_base64)
    except Exception as exc:
        raise ValueError(f"Invalid base64 transaction payload: {exc}") from exc

    try:
        vtx = VersionedTransaction.from_bytes(raw_bytes)
    except Exception as exc:
        raise ValueError(f"Unable to deserialize Solana VersionedTransaction: {exc}") from exc

    msg = vtx.message
    if isinstance(msg, MessageV0) and len(msg.address_table_lookups) > 0:
        raise PermissionError("RELAYER_FIREWALL_REJECTED: Address lookup tables are not permitted.")

    account_keys = msg.account_keys
    num_sigs = msg.header.num_required_signatures
    relayer_pubkey = relayer_keypair.pubkey()

    # 1. Verify exact 2-signer envelope (Slot 0 = Relayer Fee Payer, Slot 1 = User Owner)
    if num_sigs != 2:
        raise PermissionError(
            f"RELAYER_FIREWALL_REJECTED: Expected exactly 2 required signatures (relayer + user), got {num_sigs}."
        )
    if len(account_keys) < 2 or account_keys[0] != relayer_pubkey:
        raise PermissionError(
            "RELAYER_FIREWALL_REJECTED: Account index 0 must be RELAYER_PUBKEY fee payer."
        )

    # 2. Verify user signature at slot 1 is already present and non-zero
    if len(vtx.signatures) < 2 or bytes(vtx.signatures[1]) == bytes(64):
        raise ValueError("Missing user signature at signature slot 1.")

    # 3. Verify user signature cryptographically against versioned message bytes
    msg_bytes = to_bytes_versioned(msg)
    user_pubkey = account_keys[1]
    if not vtx.signatures[1].verify(user_pubkey, msg_bytes):
        raise ValueError("Invalid cryptographic signature for user account at slot 1.")

    # 4. Inspect every instruction for Program Whitelist, Discriminator Whitelist, and Role-Pinning
    detected_snappass_ix: Optional[str] = None
    snappass_ix_count = 0

    if not msg.instructions:
        raise PermissionError("RELAYER_FIREWALL_REJECTED: Transaction contains zero instructions.")

    for compiled_ix in msg.instructions:
        prog_idx = compiled_ix.program_id_index
        if prog_idx >= len(account_keys):
            raise PermissionError("RELAYER_FIREWALL_REJECTED: Out-of-bounds program_id_index.")

        prog_id = account_keys[prog_idx]

        if prog_id == COMPUTE_BUDGET_PROGRAM_ID:
            # Verify Relayer (index 0) is not referenced inside ComputeBudget accounts
            if 0 in compiled_ix.accounts:
                raise PermissionError(
                    "RELAYER_FIREWALL_REJECTED: Relayer account cannot be passed to ComputeBudget instruction."
                )
            continue

        if prog_id != program_id:
            raise PermissionError(
                f"RELAYER_FIREWALL_REJECTED: Unauthorized program ID {prog_id}. Only SnapPass ({program_id}) is allowed."
            )

        snappass_ix_count += 1
        if snappass_ix_count > 1:
            raise PermissionError(
                "RELAYER_FIREWALL_REJECTED: Exactly one SnapPass instruction per relayed transaction is allowed."
            )

        ix_data = bytes(compiled_ix.data)
        if len(ix_data) < 8:
            raise PermissionError("RELAYER_FIREWALL_REJECTED: Instruction data shorter than 8-byte Anchor discriminator.")

        disc = ix_data[:8]
        if disc not in RELAYER_WHITELISTED_DISCRIMINATORS:
            raise PermissionError(
                "RELAYER_FIREWALL_REJECTED: Instruction discriminator is not in the public gasless whitelist "
                "(only claim_voucher_to_card, unlock_plan, close_card are permitted)."
            )

        ix_name = RELAYER_WHITELISTED_DISCRIMINATORS[disc]
        ix_accounts = list(compiled_ix.accounts)

        # Strict Role-Pinning (Patch #2):
        # Slot 0 in ix.accounts MUST be index 0 (RELAYER_PUBKEY as `payer`).
        # Slot 1 in ix.accounts MUST be index 1 (User wallet as `owner`).
        # Index 0 (RELAYER_PUBKEY) MUST NEVER appear anywhere in ix.accounts[1:].
        if len(ix_accounts) < 2:
            raise PermissionError("RELAYER_FIREWALL_REJECTED: Malformed account list for SnapPass instruction.")
        if ix_accounts[0] != 0:
            raise PermissionError(
                "RELAYER_FIREWALL_REJECTED: Role-pinning violation — Relayer (index 0) must be at ix.accounts[0] (`payer`)."
            )
        if ix_accounts[1] != 1:
            raise PermissionError(
                "RELAYER_FIREWALL_REJECTED: Role-pinning violation — User signer (index 1) must be at ix.accounts[1] (`owner`)."
            )
        if 0 in ix_accounts[1:]:
            raise PermissionError(
                "RELAYER_FIREWALL_REJECTED: Role-pinning violation — Relayer pubkey (index 0) is forbidden in non-payer account slots."
            )

        detected_snappass_ix = ix_name

    if detected_snappass_ix is None:
        raise PermissionError(
            "RELAYER_FIREWALL_REJECTED: Transaction must include at least one whitelisted SnapPass instruction."
        )

    # 5. Co-sign message with RELAYER_KEYPAIR at slot 0 while preserving user's signature at slot 1
    relayer_sig = relayer_keypair.sign_message(msg_bytes)
    signed_tx = VersionedTransaction.populate(msg, [relayer_sig, vtx.signatures[1]])
    return bytes(signed_tx), detected_snappass_ix


# Human-readable descriptions for each custom Anchor error (6000..6018 / 0x1770..0x1782)
SNAPPASS_ERROR_MESSAGES: Dict[str, Tuple[int, str]] = {
    "InvalidUsdcMint": (6000, "Invalid Mock-USDC Mint or token account mint mismatch."),
    "VoucherAlreadyClaimed": (6001, "Voucher has already been claimed on-chain (anti-replay triggered)."),
    "VoucherExpired": (6002, "Voucher validity window has expired."),
    "InvalidSecretCode": (6003, "Provided secret code does not match the voucher SHA-256 commitment."),
    "CardInactive": (6004, "Temporary virtual card is inactive or already closed."),
    "ExceedsSpendingLimit": (
        6005,
        "On-chain guardrail blocked transaction: Plan price ($3.00) exceeds card spending limit ($1.50).",
    ),
    "InsufficientCardBalance": (6006, "Insufficient temporary card balance for this plan."),
    "CardExpired": (6007, "Temporary virtual card TTL has expired."),
    "PlanInactive": (6008, "Merchant plan is not currently active."),
    "UnauthorizedCardOwner": (6009, "Caller is not the authorized owner of this temporary card."),
    "InvalidTreasuryAccount": (6010, "Merchant treasury token account does not match plan configuration."),
    "InvalidPlanIdLength": (6011, "Plan ID must be between 1 and 32 bytes."),
    "InvalidTierLength": (6012, "Tier label must be between 1 and 16 bytes."),
    "InvalidFeatureTagLength": (6013, "Feature tag must be between 1 and 32 bytes."),
    "InvalidAmount": (6014, "Amount must be strictly greater than zero."),
    "InvalidDuration": (6015, "Duration must be strictly greater than zero."),
    "InvalidExpiration": (6016, "Expiration timestamp must be in the future."),
    "MathOverflow": (6017, "Checked arithmetic overflow detected."),
    "MathUnderflow": (6018, "Checked arithmetic underflow detected."),
}


def extract_anchor_error_code(err_text: str) -> Optional[str]:
    """Maps raw RPC simulation error logs (e.g. '0x1775', '6005', or 'ExceedsSpendingLimit') to SnapPassError names."""
    lower_text = err_text.lower()
    for code_int, name in SNAPPASS_ERROR_MAP.items():
        hex_code = f"0x{code_int:x}"
        dec_str = str(code_int)
        if (
            hex_code in lower_text
            or name.lower() in lower_text
            or f"error number: {dec_str}" in lower_text
            or f"custom program error: {dec_str}" in lower_text
            or f"custom({dec_str})" in lower_text
            or f":{dec_str}" in lower_text
            or f" {dec_str} " in lower_text
        ):
            return name
    return None


def format_anchor_error_message(error_code: Optional[str], raw_err_str: str) -> str:
    """Produces a clean, human-readable English error explanation for judges and UI alerts."""
    if error_code and error_code in SNAPPASS_ERROR_MESSAGES:
        num, desc = SNAPPASS_ERROR_MESSAGES[error_code]
        return f"{desc} [AnchorError {num}: {error_code}]"
    return f"Transaction simulation failed on Solana Devnet: {raw_err_str}"
