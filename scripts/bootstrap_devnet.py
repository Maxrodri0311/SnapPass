"""
SnapPass Devnet Bootstrap & Seeding Script (`scripts/bootstrap_devnet.py`)

Automates the entire Devnet post-deployment setup in pure Python (`solders` + `httpx` JSON-RPC)
without requiring local `solana-cli` or `anchor-cli`:
1. Generates or loads local unversioned keypairs in `.keys/relayer-keypair.json` and `.keys/merchant-keypair.json`.
2. Checks Devnet SOL balance (requests Devnet airdrop if needed or prints faucet instructions).
3. Creates a fresh 6-decimal Mock-USDC SPL Token Mint on Devnet (if not already set in `.env`).
4. Creates Associated Token Accounts (ATAs) for the Relayer/Demo-Issuer and the Merchant Treasury,
   and mints 100,000 Mock-USDC to the Demo Issuer.
5. Calls `initialize_protocol()` on the deployed SnapPass Program ID to initialize `ProtocolConfig`
   (`seeds = [b"config"]`) and `vault_token_account` (`seeds = [b"vault", usdc_mint]`).
6. Seeds the 3 canonical Demo `MerchantPlan` PDAs (`analytics-24h`, `ai-copilot-7d`, `pro-bundle-30d`).
7. Writes the ready-to-use `.env` file and prints the `CONTEXT_SYNC.md` block for Notebook 2.
"""

from __future__ import annotations

import argparse
import json
import os
import struct
import sys
from pathlib import Path
from typing import List

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from dotenv import load_dotenv
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.system_program import CreateAccountParams, create_account

from backend.rpc_client import SolanaRpcClient
from backend.solana_codec import (
    ASSOCIATED_TOKEN_PROGRAM_ID,
    RENT_SYSVAR_ID,
    SYSTEM_PROGRAM_ID,
    TOKEN_PROGRAM_ID,
    build_create_plan_ix,
    build_initialize_protocol_ix,
    derive_associated_token_address,
    derive_config_pda,
    derive_plan_pda,
    derive_vault_pda,
)

KEYS_DIR = ROOT_DIR / ".keys"
ENV_PATH = ROOT_DIR / ".env"

DEMO_PLANS = [
    {
        "plan_id": "analytics-24h",
        "tier": "PRO",
        "feature_tag": "feat:analytics_pro",
        "title": "Real-Time On-Chain Analytics Pro",
        "price_usdc": 750_000,       # $0.75 USDC
        "duration_secs": 86_400,     # 24 Hours
    },
    {
        "plan_id": "ai-copilot-7d",
        "tier": "PRO",
        "feature_tag": "feat:ai_copilot",
        "title": "Autonomous AI Copilot Module",
        "price_usdc": 1_500_000,     # $1.50 USDC
        "duration_secs": 604_800,    # 7 Days
    },
    {
        "plan_id": "pro-bundle-30d",
        "tier": "ENTERPRISE",
        "feature_tag": "feat:pro_bundle",
        "title": "Full Suite Enterprise Bundle",
        "price_usdc": 3_000_000,     # $3.00 USDC
        "duration_secs": 2_592_000,  # 30 Days
    },
]


def load_or_create_keypair(path: Path) -> Keypair:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        raw = json.loads(path.read_text(encoding="utf-8"))
        return Keypair.from_bytes(bytes(raw))
    kp = Keypair()
    path.write_text(json.dumps(list(bytes(kp))), encoding="utf-8")
    return kp


def build_initialize_mint_ix(mint: Pubkey, decimals: int, mint_authority: Pubkey) -> Instruction:
    # SPL Token InitializeMint instruction (tag = 0)
    data = struct.pack("<B B 32s B 32s", 0, decimals, bytes(mint_authority), 0, bytes(32))
    accounts = [
        AccountMeta(pubkey=mint, is_signer=False, is_writable=True),
        AccountMeta(pubkey=RENT_SYSVAR_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=TOKEN_PROGRAM_ID, data=data, accounts=accounts)


def build_create_ata_idempotent_ix(payer: Pubkey, ata: Pubkey, owner: Pubkey, mint: Pubkey) -> Instruction:
    # AssociatedTokenProgram CreateIdempotent instruction (tag = 1)
    accounts = [
        AccountMeta(pubkey=payer, is_signer=True, is_writable=True),
        AccountMeta(pubkey=ata, is_signer=False, is_writable=True),
        AccountMeta(pubkey=owner, is_signer=False, is_writable=False),
        AccountMeta(pubkey=mint, is_signer=False, is_writable=False),
        AccountMeta(pubkey=SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
        AccountMeta(pubkey=TOKEN_PROGRAM_ID, is_signer=False, is_writable=False),
    ]
    return Instruction(program_id=ASSOCIATED_TOKEN_PROGRAM_ID, data=b"\x01", accounts=accounts)


def build_mint_to_ix(mint: Pubkey, dest_ata: Pubkey, authority: Pubkey, amount: int) -> Instruction:
    # SPL Token MintTo instruction (tag = 7)
    data = struct.pack("<B Q", 7, amount)
    accounts = [
        AccountMeta(pubkey=mint, is_signer=False, is_writable=True),
        AccountMeta(pubkey=dest_ata, is_signer=False, is_writable=True),
        AccountMeta(pubkey=authority, is_signer=True, is_writable=False),
    ]
    return Instruction(program_id=TOKEN_PROGRAM_ID, data=data, accounts=accounts)


def main() -> None:
    load_dotenv(ENV_PATH)
    parser = argparse.ArgumentParser(description="Bootstrap SnapPass on Solana Devnet")
    parser.add_argument(
        "--program-id",
        default=os.getenv("SNAPPASS_PROGRAM_ID", ""),
        help="Deployed SnapPass Program ID on Devnet (from beta.solpg.io)",
    )
    parser.add_argument(
        "--rpc-url",
        default=os.getenv("SOLANA_RPC_URL", "https://api.devnet.solana.com"),
        help="Solana Devnet RPC URL",
    )
    parser.add_argument(
        "--generate-keys-only",
        action="store_true",
        help="Only generate local .keys/ keypairs and print pubkeys without broadcasting transactions",
    )
    args = parser.parse_args()

    relayer_kp = load_or_create_keypair(KEYS_DIR / "relayer-keypair.json")
    merchant_kp = load_or_create_keypair(KEYS_DIR / "merchant-keypair.json")

    print("=" * 72)
    print("SnapPass Devnet Bootstrap")
    print("=" * 72)
    print(f"Relayer / Admin Pubkey : {relayer_kp.pubkey()}")
    print(f"Merchant Pubkey        : {merchant_kp.pubkey()}")

    if args.generate_keys_only:
        print("\n[--generate-keys-only] Local keypairs ready in .keys/ (ignored by git).")
        print(f"Fund Relayer on Devnet Faucet (`https://faucet.solana.com`): {relayer_kp.pubkey()}")
        return

    if not args.program_id or args.program_id.startswith("SnapPass1111"):
        print(
            "\n[!] Provide your real Devnet Program ID via `--program-id <PUBKEY>` "
            "or set `SNAPPASS_PROGRAM_ID` in `.env` after deploying on beta.solpg.io."
        )
        sys.exit(1)

    program_id = Pubkey.from_string(args.program_id)
    client = SolanaRpcClient(args.rpc_url)

    # 1. Check Relayer SOL Balance
    sol_balance = client.get_balance(relayer_kp.pubkey()) / 1_000_000_000
    print(f"Relayer Devnet Balance : {sol_balance:.4f} SOL")
    if sol_balance < 0.15:
        print("Attempting Devnet airdrop of 1 SOL...")
        try:
            air_sig = client.request_airdrop(relayer_kp.pubkey(), 1_000_000_000)
            client.confirm_transaction(air_sig)
            print("Airdrop confirmed!")
        except Exception as exc:
            print(f"[!] Airdrop rate-limited ({exc}).")
            print(f"Please send at least 0.25 Devnet SOL to: {relayer_kp.pubkey()} via https://faucet.solana.com")
            if sol_balance < 0.05:
                sys.exit(1)

    # 2. Check if ProtocolConfig PDA already exists on-chain
    config_pda, _ = derive_config_pda(program_id)
    cfg_data = client.get_account_data(config_pda)

    if cfg_data is not None and len(cfg_data) >= 74:
        usdc_mint = Pubkey.from_bytes(cfg_data[40:72])
        print(f"Existing ProtocolConfig found! Canonical Mock-USDC Mint: {usdc_mint}")
    else:
        mint_kp = load_or_create_keypair(KEYS_DIR / "usdc-mint-keypair.json")
        usdc_mint = mint_kp.pubkey()
        mint_data = client.get_account_data(usdc_mint)
        if mint_data is None:
            print(f"Creating Mock-USDC Mint (6 decimals): {usdc_mint} ...")
            rent_lamports = client.get_minimum_balance_for_rent_exemption(82)
            create_mint_acc_ix = create_account(
                CreateAccountParams(
                    from_pubkey=relayer_kp.pubkey(),
                    to_pubkey=usdc_mint,
                    lamports=rent_lamports,
                    space=82,
                    owner=TOKEN_PROGRAM_ID,
                )
            )
            init_mint_ix = build_initialize_mint_ix(usdc_mint, 6, relayer_kp.pubkey())
            sig = client.send_and_confirm_instructions([create_mint_acc_ix, init_mint_ix], [relayer_kp, mint_kp])
            print(f"  -> Mock-USDC Mint created! Tx: {sig}")

        print("Initializing ProtocolConfig & Vault Token Account PDA...")
        init_proto_ix = build_initialize_protocol_ix(relayer_kp.pubkey(), usdc_mint, program_id)
        sig = client.send_and_confirm_instructions([init_proto_ix], [relayer_kp])
        print(f"  -> ProtocolInitialized! Tx: {sig}")

    vault_pda, _ = derive_vault_pda(usdc_mint, program_id)
    relayer_ata = derive_associated_token_address(relayer_kp.pubkey(), usdc_mint)
    merchant_ata = derive_associated_token_address(merchant_kp.pubkey(), usdc_mint)

    # 3. Create ATAs for Demo Issuer (Relayer) & Merchant Treasury and Mint 100,000 Mock-USDC
    print("Ensuring Demo Issuer & Merchant Treasury ATAs exist and are funded...")
    create_relayer_ata_ix = build_create_ata_idempotent_ix(
        relayer_kp.pubkey(), relayer_ata, relayer_kp.pubkey(), usdc_mint
    )
    create_merchant_ata_ix = build_create_ata_idempotent_ix(
        relayer_kp.pubkey(), merchant_ata, merchant_kp.pubkey(), usdc_mint
    )
    mint_to_issuer_ix = build_mint_to_ix(
        usdc_mint, relayer_ata, relayer_kp.pubkey(), 100_000 * 1_000_000
    )
    sig = client.send_and_confirm_instructions(
        [create_relayer_ata_ix, create_merchant_ata_ix, mint_to_issuer_ix],
        [relayer_kp],
    )
    print(f"  -> ATAs initialized & 100,000 Mock-USDC minted! Tx: {sig}")

    # 4. Seed the 3 Demo MerchantPlan PDAs
    plan_pdas = {}
    for plan in DEMO_PLANS:
        pda, _ = derive_plan_pda(merchant_kp.pubkey(), plan["plan_id"], program_id)
        plan_pdas[plan["plan_id"]] = str(pda)
        info = client.get_account_data(pda)
        if info is not None:
            print(f"Plan '{plan['plan_id']}' already exists at PDA: {pda}")
            continue
        print(f"Seeding MerchantPlan '{plan['plan_id']}' ({plan['feature_tag']}) -> {pda} ...")
        ix = build_create_plan_ix(
            payer=relayer_kp.pubkey(),
            merchant=merchant_kp.pubkey(),
            treasury=merchant_ata,
            plan_id=plan["plan_id"],
            tier=plan["tier"],
            feature_tag=plan["feature_tag"],
            price_usdc=plan["price_usdc"],
            duration_secs=plan["duration_secs"],
            program_id=program_id,
        )
        sig = client.send_and_confirm_instructions([ix], [relayer_kp, merchant_kp])
        print(f"  -> Created plan '{plan['plan_id']}'! Tx: {sig}")

    # 5. Write local .env file
    env_content = f"""SOLANA_CLUSTER=devnet
SOLANA_RPC_URL={args.rpc_url}
SNAPPASS_PROGRAM_ID={program_id}
USDC_MINT_ADDRESS={usdc_mint}
PROTOCOL_CONFIG_PDA={config_pda}
VAULT_TOKEN_ACCOUNT_PDA={vault_pda}
RELAYER_PUBKEY={relayer_kp.pubkey()}
MERCHANT_PUBKEY={merchant_kp.pubkey()}
MERCHANT_TREASURY_ATA={merchant_ata}
DEMO_ISSUER_REFUND_ATA={relayer_ata}
RELAYER_KEYPAIR_PATH=.keys/relayer-keypair.json
MERCHANT_KEYPAIR_PATH=.keys/merchant-keypair.json
PLAN_ANALYTICS_24H_PDA={plan_pdas['analytics-24h']}
PLAN_AICOPILOT_7D_PDA={plan_pdas['ai-copilot-7d']}
PLAN_PROBUNDLE_30D_PDA={plan_pdas['pro-bundle-30d']}
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,*
RATE_LIMIT_RELAY_PER_MIN=20
RATE_LIMIT_MINT_VOUCHER_PER_MIN=5
"""
    ENV_PATH.write_text(env_content, encoding="utf-8")
    print("\n[+] Wrote local `.env` successfully (blocked by .gitignore).")
    print("\n=== COPY THIS BLOCK TO .planning/CONTEXT_SYNC.md FOR NOTEBOOK 2 ===")
    print(env_content)


if __name__ == "__main__":
    main()
