"""
Unit Tests for SnapPass Binary Deserializers, PDA Derivations,
and Relayer Instruction Firewall + Role-Pinning (`backend/tests/test_security_and_codec.py`).
"""

from __future__ import annotations

import base64
import hashlib
import struct
import time

import pytest
from solders.hash import Hash
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.message import Message, to_bytes_versioned
from solders.pubkey import Pubkey
from solders.signature import Signature
from solders.transaction import Transaction, VersionedTransaction

from backend.solana_codec import (
    SYSTEM_PROGRAM_ID,
    account_discriminator,
    audit_and_cosign_transaction,
    build_claim_voucher_to_card_ix,
    build_close_card_ix,
    build_create_voucher_ix,
    build_unlock_plan_ix,
    derive_card_pda,
    derive_entitlement_pda,
    deserialize_entitlement_pass,
    deserialize_protocol_config,
    deserialize_temp_card,
    encode_borsh_string,
)


def _create_partial_user_tx(ixs, relayer_pubkey: Pubkey, user_kp: Keypair) -> str:
    bh = Hash.default()
    msg = Message.new_with_blockhash(ixs, relayer_pubkey, bh)
    user_sig = user_kp.sign_message(to_bytes_versioned(msg))
    vtx = VersionedTransaction.populate(msg, [Signature.default(), user_sig])
    return base64.b64encode(bytes(vtx)).decode("ascii")


def test_account_space_and_borsh_deserializers() -> None:
    program_id = Keypair().pubkey()
    admin = Keypair().pubkey()
    mint = Keypair().pubkey()

    # 1. ProtocolConfig = 74 bytes
    cfg_raw = (
        account_discriminator("ProtocolConfig")
        + bytes(admin)
        + bytes(mint)
        + struct.pack("<BB", 254, 255)
    )
    assert len(cfg_raw) == 74
    cfg = deserialize_protocol_config(cfg_raw)
    assert cfg["admin"] == str(admin)
    assert cfg["usdc_mint"] == str(mint)
    assert cfg["vault_bump"] == 254
    assert cfg["bump"] == 255

    # 2. TempCardAccount = 66 bytes
    owner = Keypair().pubkey()
    card_pda, bump = derive_card_pda(owner, program_id)
    future_ts = int(time.time()) + 3600
    card_raw = (
        account_discriminator("TempCardAccount")
        + bytes(owner)
        + struct.pack("<QQqBB", 4_250_000, 1_500_000, future_ts, 1, bump)
    )
    assert len(card_raw) == 66
    card = deserialize_temp_card(card_raw, card_pda)
    assert card["exists"] is True
    assert card["balance_usdc"] == 4_250_000
    assert card["balance_display"] == "$4.25"
    assert card["spending_limit_usdc"] == 1_500_000
    assert card["is_active"] is True
    assert card["is_expired"] is False

    # 3. EntitlementPass = up to 206 bytes
    merchant = Keypair().pubkey()
    plan_id = "analytics-24h"
    ent_pda, ent_bump = derive_entitlement_pda(owner, merchant, plan_id, program_id)
    receipt_hash = hashlib.sha256(b"receipt-001").digest()
    ent_raw = (
        account_discriminator("EntitlementPass")
        + bytes(owner)
        + bytes(merchant)
        + encode_borsh_string(plan_id)
        + encode_borsh_string("PRO")
        + encode_borsh_string("feat:analytics_pro")
        + struct.pack("<qB", future_ts, 1)
        + receipt_hash
        + struct.pack("<B", ent_bump)
    )
    assert len(ent_raw) <= 206
    ent = deserialize_entitlement_pass(ent_raw, ent_pda)
    assert ent["active"] is True
    assert ent["valid"] is True
    assert ent["plan_id"] == "analytics-24h"
    assert ent["tier"] == "PRO"
    assert ent["feature_tag"] == "feat:analytics_pro"
    assert ent["receipt_hash"] == receipt_hash.hex()


def test_relayer_firewall_allows_valid_user_instructions() -> None:
    relayer_kp = Keypair()
    user_kp = Keypair()
    program_id = Keypair().pubkey()

    ix = build_claim_voucher_to_card_ix(
        payer=relayer_kp.pubkey(),
        owner=user_kp.pubkey(),
        secret_code="SNAP-2026-TEST-0001",
        spending_limit=1_500_000,
        card_ttl_secs=3600,
        program_id=program_id,
    )
    b64_tx = _create_partial_user_tx([ix], relayer_kp.pubkey(), user_kp)
    signed_bytes, ix_name = audit_and_cosign_transaction(b64_tx, relayer_kp, program_id)
    assert ix_name == "claim_voucher_to_card"

    # Verify both signatures (Relayer slot 0 + User slot 1) are now cryptographically valid
    final_vtx = VersionedTransaction.from_bytes(signed_bytes)
    msg_bytes = bytes(final_vtx.message)
    assert final_vtx.signatures[0].verify(relayer_kp.pubkey(), msg_bytes)
    assert final_vtx.signatures[1].verify(user_kp.pubkey(), msg_bytes)


def test_relayer_firewall_blocks_unauthorized_program() -> None:
    relayer_kp = Keypair()
    user_kp = Keypair()
    program_id = Keypair().pubkey()

    # Attempt to sneak a SystemProgram transfer draining the Relayer
    malicious_ix = Instruction(
        program_id=SYSTEM_PROGRAM_ID,
        data=b"\x02\x00\x00\x00" + struct.pack("<Q", 1_000_000_000),
        accounts=[
            AccountMeta(pubkey=relayer_kp.pubkey(), is_signer=True, is_writable=True),
            AccountMeta(pubkey=user_kp.pubkey(), is_signer=True, is_writable=True),
        ],
    )
    b64_tx = _create_partial_user_tx([malicious_ix], relayer_kp.pubkey(), user_kp)
    with pytest.raises(PermissionError, match="Unauthorized program ID"):
        audit_and_cosign_transaction(b64_tx, relayer_kp, program_id)


def test_relayer_firewall_blocks_role_pinning_attack() -> None:
    relayer_kp = Keypair()
    attacker_kp = Keypair()
    program_id = Keypair().pubkey()
    usdc_mint = Keypair().pubkey()
    attacker_ata = Keypair().pubkey()

    # Attacker crafts a `close_card` instruction but places `relayer_kp.pubkey()` in BOTH `payer` and `owner`
    # or swaps `relayer_kp.pubkey()` into `refund_token_account` to abuse Relayer's signature
    bad_ix = build_close_card_ix(
        payer=relayer_kp.pubkey(),
        owner=attacker_kp.pubkey(),
        usdc_mint=usdc_mint,
        refund_token_account=relayer_kp.pubkey(),  # Index 0 appears in slot 5!
        program_id=program_id,
    )
    b64_tx = _create_partial_user_tx([bad_ix], relayer_kp.pubkey(), attacker_kp)
    with pytest.raises(PermissionError, match="Role-pinning violation"):
        audit_and_cosign_transaction(b64_tx, relayer_kp, program_id)


def test_relayer_firewall_blocks_admin_or_issuer_instructions() -> None:
    relayer_kp = Keypair()
    attacker_kp = Keypair()
    program_id = Keypair().pubkey()
    usdc_mint = Keypair().pubkey()
    issuer_ata = Keypair().pubkey()

    # `create_voucher` is not in RELAYER_WHITELISTED_DISCRIMINATORS
    admin_ix = build_create_voucher_ix(
        issuer=relayer_kp.pubkey(),
        usdc_mint=usdc_mint,
        issuer_token_account=issuer_ata,
        voucher_hash=hashlib.sha256(b"code").digest(),
        amount=5_000_000,
        expires_at=int(time.time()) + 3600,
        program_id=program_id,
    )
    # Add attacker as dummy signer so transaction has 2 signers
    accounts_with_attacker = [
        AccountMeta(pubkey=relayer_kp.pubkey(), is_signer=True, is_writable=True),
        AccountMeta(pubkey=attacker_kp.pubkey(), is_signer=True, is_writable=False),
    ] + list(admin_ix.accounts)[1:]
    crafted_ix = Instruction(program_id=program_id, data=admin_ix.data, accounts=accounts_with_attacker)

    b64_tx = _create_partial_user_tx([crafted_ix], relayer_kp.pubkey(), attacker_kp)
    with pytest.raises(PermissionError, match="not in the public gasless whitelist"):
        audit_and_cosign_transaction(b64_tx, relayer_kp, program_id)


def test_fastapi_endpoints_config_and_agent_guardrail() -> None:
    from fastapi.testclient import TestClient
    from backend.main import app

    client = TestClient(app)

    # 1. GET /api/v1/config
    cfg_resp = client.get("/api/v1/config")
    assert cfg_resp.status_code == 200
    cfg = cfg_resp.json()
    assert cfg["network"] == "devnet"
    assert len(cfg["plans"]) == 3
    assert cfg["plans"][0]["plan_id"] == "analytics-24h"
    assert cfg["plans"][0]["price_usdc"] == 750_000

    # 2. POST /api/v1/agent/auto-unlock (Safe Autonomous Mode)
    ok_resp = client.post(
        "/api/v1/agent/auto-unlock",
        json={
            "task_prompt": "Analyze real-time Solana DEX volume anomalies for the next 12 hours",
            "simulate_hallucination": False,
        },
    )
    assert ok_resp.status_code == 200
    ok_data = ok_resp.json()
    assert ok_data["selected_plan_id"] == "analytics-24h"
    assert ok_data["price_usdc"] == 750_000
    assert ok_data["card_spending_limit_usdc"] == 1_500_000

    # 3. POST /api/v1/agent/auto-unlock (Hallucination / Overspend Blocked by Smart Contract)
    block_resp = client.post(
        "/api/v1/agent/auto-unlock",
        json={
            "task_prompt": "Buy the full enterprise bundle immediately",
            "simulate_hallucination": True,
        },
    )
    assert block_resp.status_code == 200
    block_data = block_resp.json()
    assert block_data["selected_plan_id"] == "pro-bundle-30d"
    assert block_data["price_usdc"] == 3_000_000
    assert block_data["onchain_status"] == "BLOCKED_BY_SMART_CONTRACT"
    assert block_data["error_code"] == "ExceedsSpendingLimit"

    # 4. Verify simulated_overspend_test alias flag works identically
    alias_resp = client.post(
        "/api/v1/agent/auto-unlock",
        json={
            "task_prompt": "Buy enterprise bundle via alias flag",
            "simulated_overspend_test": True,
        },
    )
    assert alias_resp.status_code == 200
    assert alias_resp.json()["onchain_status"] == "BLOCKED_BY_SMART_CONTRACT"


def test_relayer_firewall_blocks_multiple_snappass_instructions() -> None:
    relayer_kp = Keypair()
    user_kp = Keypair()
    program_id = Keypair().pubkey()
    usdc_mint = Keypair().pubkey()
    refund_ata = Keypair().pubkey()

    ix1 = build_claim_voucher_to_card_ix(
        payer=relayer_kp.pubkey(),
        owner=user_kp.pubkey(),
        secret_code="SNAP-2026-MULTI-0001",
        spending_limit=1_500_000,
        card_ttl_secs=3600,
        program_id=program_id,
    )
    ix2 = build_close_card_ix(
        payer=relayer_kp.pubkey(),
        owner=user_kp.pubkey(),
        usdc_mint=usdc_mint,
        refund_token_account=refund_ata,
        program_id=program_id,
    )
    b64_tx = _create_partial_user_tx([ix1, ix2], relayer_kp.pubkey(), user_kp)
    with pytest.raises(
        PermissionError,
        match="Exactly one SnapPass instruction per relayed transaction is allowed",
    ):
        audit_and_cosign_transaction(b64_tx, relayer_kp, program_id)


def test_to_bytes_versioned_legacy_transaction_verification() -> None:
    relayer_kp = Keypair()
    user_kp = Keypair()
    program_id = Keypair().pubkey()

    ix = build_claim_voucher_to_card_ix(
        payer=relayer_kp.pubkey(),
        owner=user_kp.pubkey(),
        secret_code="SNAP-2026-LEGACY-9999",
        spending_limit=2_000_000,
        card_ttl_secs=7200,
        program_id=program_id,
    )
    bh = Hash.default()
    legacy_msg = Message.new_with_blockhash([ix], relayer_kp.pubkey(), bh)
    legacy_tx = Transaction.new_unsigned(legacy_msg)
    legacy_tx.partial_sign([user_kp], bh)

    b64_legacy = base64.b64encode(bytes(legacy_tx)).decode("ascii")
    signed_bytes, ix_name = audit_and_cosign_transaction(b64_legacy, relayer_kp, program_id)
    assert ix_name == "claim_voucher_to_card"

    final_vtx = VersionedTransaction.from_bytes(signed_bytes)
    versioned_bytes = to_bytes_versioned(final_vtx.message)
    assert final_vtx.signatures[0].verify(relayer_kp.pubkey(), versioned_bytes)
    assert final_vtx.signatures[1].verify(user_kp.pubkey(), versioned_bytes)


def test_health_endpoint_keypair_json_env_and_config_contract(monkeypatch) -> None:
    import json
    from fastapi.testclient import TestClient
    from backend.main import _load_or_ephemeral_keypair, app

    client = TestClient(app)

    # 1. Verify GET /health
    health_resp = client.get("/health")
    assert health_resp.status_code == 200
    h_data = health_resp.json()
    assert h_data["status"] == "ok"
    assert h_data["cluster"] == "devnet"
    assert "program_id" in h_data
    assert "relayer_pubkey" in h_data

    # 2. Verify exact top-level keys of GET /api/v1/config for NB2 Frontend
    cfg_resp = client.get("/api/v1/config")
    assert cfg_resp.status_code == 200
    cfg = cfg_resp.json()
    required_keys = {
        "rpc_url",
        "program_id",
        "usdc_mint",
        "protocol_config_pda",
        "vault_token_pda",
        "relayer_pubkey",
        "merchant_pubkey",
        "merchant_treasury_token",
        "demo_refund_token_account",
        "plans",
    }
    assert required_keys.issubset(set(cfg.keys()))
    assert len(cfg["plans"]) == 3
    for plan in cfg["plans"]:
        assert "plan_id" in plan
        assert "plan_pda" in plan

    # 3. Verify priority loading of keypair from RELAYER_KEYPAIR_JSON env var
    custom_kp = Keypair()
    custom_json_array = json.dumps(list(bytes(custom_kp)))
    monkeypatch.setenv("RELAYER_KEYPAIR_JSON", custom_json_array)
    loaded_kp = _load_or_ephemeral_keypair(
        "RELAYER_KEYPAIR_PATH",
        ".keys/relayer-keypair.json",
        env_json_key="RELAYER_KEYPAIR_JSON",
    )
    assert loaded_kp.pubkey() == custom_kp.pubkey()


def test_relay_structured_anchor_error_400_format(monkeypatch) -> None:
    from fastapi.testclient import TestClient
    import backend.main as main_mod
    from backend.rpc_client import SolanaRpcError

    st = main_mod.get_runtime_state()
    relayer_kp: Keypair = st["relayer_kp"]
    program_id: Pubkey = st["program_id"]
    user_kp = Keypair()

    ix = build_unlock_plan_ix(
        payer=relayer_kp.pubkey(),
        owner=user_kp.pubkey(),
        usdc_mint=st["usdc_mint"],
        merchant=st["merchant_kp"].pubkey(),
        merchant_treasury_token=st["merchant_ata"],
        plan_id="pro-bundle-30d",
        receipt_hash=hashlib.sha256(b"overspend").digest(),
        program_id=program_id,
    )
    b64_tx = _create_partial_user_tx([ix], relayer_kp.pubkey(), user_kp)

    def _mock_send_raw_tx(self, tx_bytes: bytes, skip_preflight: bool = False, preflight_commitment: str = "confirmed"):
        raise SolanaRpcError(
            "RPC sendTransaction error: {'code': -32002, 'message': 'Transaction simulation failed: "
            "Error processing Instruction 0: custom program error: 0x1775'}"
        )

    monkeypatch.setattr(main_mod.SolanaRpcClient, "send_raw_transaction", _mock_send_raw_tx)

    client = TestClient(main_mod.app)
    resp = client.post("/api/v1/relay", json={"transaction_base64": b64_tx})
    assert resp.status_code == 400
    detail = resp.json()["detail"]
    assert set(detail.keys()) == {"error_code", "message", "program_log"}
    assert detail["error_code"] == "ExceedsSpendingLimit"
    assert "AnchorError 6005: ExceedsSpendingLimit" in detail["message"]
    assert "0x1775" in detail["program_log"]


def test_assistant_ask_endpoint() -> None:
    from fastapi.testclient import TestClient
    from backend.main import app

    client = TestClient(app)
    resp = client.post(
        "/api/v1/assistant/ask",
        json={
            "question": "Why does the smart contract block an AI agent overspend with 0x1775?",
            "card_balance_display": "$4.25",
            "spending_limit_display": "$1.50",
            "unlocked_count": 1,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "answer" in body
    assert "$4.25" in body["answer"]
    assert "ExceedsSpendingLimit" in body["answer"]
    assert isinstance(body["suggested_followups"], list)
    assert len(body["suggested_followups"]) >= 2
    assert body["highlight_track"] == "Best Agentic App on Solana ($250)"




