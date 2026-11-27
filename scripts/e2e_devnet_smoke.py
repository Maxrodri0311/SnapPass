"""
End-to-End Live Solana Devnet Smoke Test (`scripts/e2e_devnet_smoke.py`)

Uses FastAPI `TestClient(app)` (no background uvicorn daemon) against LIVE Solana Devnet
to verify the complete zero-SOL ephemeral wallet lifecycle:
  Step A: `GET /api/v1/config` -> Verify live Program ID and 3 seeded plans.
  Step B: `POST /api/v1/demo/mint-voucher` -> Mint $5.00 Mock-USDC voucher on Devnet.
  Step C: Partial-sign `claim_voucher_to_card` ($1.50 spending limit, 3600s TTL) with a fresh
          0-SOL ephemeral keypair and relay gaslessly via `POST /api/v1/relay` -> verify `GET /api/v1/cards/{owner}`.
  Step D: Call `POST /api/v1/agent/auto-unlock` in Overspend Mode (`simulate_hallucination=True`)
          with the live ephemeral keypair -> confirm real on-chain rejection `ExceedsSpendingLimit` (6005 / 0x1775).
  Step E: Call `POST /api/v1/agent/auto-unlock` in Safe Mode (`simulate_hallucination=False`)
          with the live ephemeral keypair -> confirm real Devnet unlock of `analytics-24h` ($0.75)
          and verify `GET /api/v1/entitlements/{owner}/{merchant}/analytics-24h` returns `valid: True`.
  Step F: Partial-sign `close_card` refunding remaining $4.25 Mock-USDC to `DEMO_ISSUER_REFUND_ATA`
          and relay via `POST /api/v1/relay` -> verify `is_active: False` and `balance_usdc: 0`.
"""

from __future__ import annotations

import base64
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR))

from fastapi.testclient import TestClient
from solders.keypair import Keypair
from solders.message import Message, to_bytes_versioned
from solders.pubkey import Pubkey
from solders.signature import Signature
from solders.transaction import VersionedTransaction

from backend.main import app
from backend.rpc_client import SolanaRpcClient
from backend.solana_codec import (
    build_claim_voucher_to_card_ix,
    build_close_card_ix,
)


def build_partial_b64_tx(ix, relayer_pub: Pubkey, user_kp: Keypair, rpc: SolanaRpcClient) -> str:
    bh = rpc.get_latest_blockhash(commitment="confirmed")
    msg = Message.new_with_blockhash([ix], relayer_pub, bh)
    user_sig = user_kp.sign_message(to_bytes_versioned(msg))
    vtx = VersionedTransaction.populate(msg, [Signature.default(), user_sig])
    return base64.b64encode(bytes(vtx)).decode("ascii")


def main() -> None:
    client = TestClient(app)

    print("=" * 76)
    print("SNAPPASS LIVE SOLANA DEVNET E2E SMOKE TEST (0-SOL EPHEMERAL WALLET)")
    print("=" * 76)

    # -------------------------------------------------------------------------
    # Step A: GET /api/v1/config
    # -------------------------------------------------------------------------
    print("\n[Step A] Fetching GET /api/v1/config ...")
    cfg_resp = client.get("/api/v1/config")
    assert cfg_resp.status_code == 200, f"Config failed: {cfg_resp.text}"
    cfg = cfg_resp.json()
    print(f"  -> Program ID            : {cfg['program_id']}")
    print(f"  -> Mock-USDC Mint        : {cfg['usdc_mint']}")
    print(f"  -> ProtocolConfig PDA    : {cfg['protocol_config_pda']}")
    print(f"  -> Vault Token PDA       : {cfg['vault_token_pda']}")
    print(f"  -> Relayer Fee Payer     : {cfg['relayer_pubkey']}")
    print(f"  -> Merchant Authority    : {cfg['merchant_pubkey']}")
    assert cfg["program_id"] == "9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv"
    assert len(cfg["plans"]) == 3

    program_id = Pubkey.from_string(cfg["program_id"])
    usdc_mint = Pubkey.from_string(cfg["usdc_mint"])
    relayer_pub = Pubkey.from_string(cfg["relayer_pubkey"])
    merchant_pub = Pubkey.from_string(cfg["merchant_pubkey"])
    refund_ata = Pubkey.from_string(cfg["demo_refund_token_account"])
    rpc = SolanaRpcClient(cfg["rpc_url"])

    # Generate a brand-new 0-SOL Ephemeral Keypair (simulating browser user / AI agent)
    ephemeral_kp = Keypair()
    ephemeral_pub = ephemeral_kp.pubkey()
    ephemeral_hex = bytes(ephemeral_kp).hex()
    print(f"  -> Fresh 0-SOL Ephemeral : {ephemeral_pub}")

    # -------------------------------------------------------------------------
    # Step B: POST /api/v1/demo/mint-voucher ($5.00 USDC)
    # -------------------------------------------------------------------------
    print("\n[Step B] Minting $5.00 Mock-USDC Demo Voucher on Devnet ...")
    mint_resp = client.post(
        "/api/v1/demo/mint-voucher",
        json={"amount_usdc": 5_000_000, "ttl_secs": 86400},
    )
    assert mint_resp.status_code == 200, f"Mint voucher failed: {mint_resp.text}"
    voucher = mint_resp.json()
    secret_code = voucher["secret_code"]
    print(f"  -> Secret Code           : {secret_code}")
    print(f"  -> Voucher PDA           : {voucher['voucher_pda']}")
    print(f"  -> Mint Tx Signature     : {voucher['tx_signature']}")
    print(f"  -> Explorer URL          : {voucher['explorer_url']}")

    # -------------------------------------------------------------------------
    # Step C: Gasless `claim_voucher_to_card` via POST /api/v1/relay
    # -------------------------------------------------------------------------
    print("\n[Step C] Claiming Voucher into Scoped TempCardAccount ($1.50 limit, 3600s TTL) ...")
    claim_ix = build_claim_voucher_to_card_ix(
        payer=relayer_pub,
        owner=ephemeral_pub,
        secret_code=secret_code,
        spending_limit=1_500_000,  # $1.50 per-tx limit
        card_ttl_secs=3600,
        program_id=program_id,
    )
    claim_b64 = build_partial_b64_tx(claim_ix, relayer_pub, ephemeral_kp, rpc)
    relay_claim_resp = client.post("/api/v1/relay", json={"transaction_base64": claim_b64})
    assert relay_claim_resp.status_code == 200, f"Relay claim failed: {relay_claim_resp.text}"
    relay_claim = relay_claim_resp.json()
    print(f"  -> Relay Status          : {relay_claim['status']} ({relay_claim['instruction_type']})")
    print(f"  -> Claim Tx Signature    : {relay_claim['tx_signature']}")
    print(f"  -> Explorer URL          : {relay_claim['explorer_url']}")

    card_resp = client.get(f"/api/v1/cards/{ephemeral_pub}")
    assert card_resp.status_code == 200, f"Card lookup failed: {card_resp.text}"
    card = card_resp.json()
    print(
        f"  -> Live TempCard PDA     : {card['pda']} | Balance: {card['balance_display']} "
        f"| Limit: {card['spending_limit_display']} | Active: {card['is_active']}"
    )
    assert card["exists"] is True
    assert card["is_active"] is True
    assert card["balance_usdc"] == 5_000_000
    assert card["spending_limit_usdc"] == 1_500_000

    # -------------------------------------------------------------------------
    # Step D: POST /api/v1/agent/auto-unlock (Overspend Blocked On-Chain)
    # -------------------------------------------------------------------------
    print("\n[Step D] Testing AI Agent Safe-Spend Guardrail (Overspend $3.00 > $1.50 limit) ...")
    overspend_resp = client.post(
        "/api/v1/agent/auto-unlock",
        json={
            "task_prompt": "Upgrade to full enterprise bundle immediately",
            "agent_card_secret_key_hex": ephemeral_hex,
            "simulate_hallucination": True,
        },
    )
    assert overspend_resp.status_code == 200, f"Agent overspend call failed: {overspend_resp.text}"
    overspend = overspend_resp.json()
    print(f"  -> Agent Decision        : {overspend['agent_decision']}")
    print(f"  -> On-Chain Status       : {overspend['onchain_status']}")
    print(f"  -> Error Code            : {overspend['error_code']}")
    print(f"  -> RPC Program Log       : {overspend['program_log'][:160]}...")
    assert overspend["onchain_status"] == "BLOCKED_BY_SMART_CONTRACT"
    assert overspend["error_code"] == "ExceedsSpendingLimit"

    # -------------------------------------------------------------------------
    # Step E: POST /api/v1/agent/auto-unlock (Safe Unlock of `analytics-24h` @ $0.75)
    # -------------------------------------------------------------------------
    print("\n[Step E] Testing AI Agent Safe Autonomous Purchase ('analytics-24h' @ $0.75 <= $1.50) ...")
    safe_resp = client.post(
        "/api/v1/agent/auto-unlock",
        json={
            "task_prompt": "Analyze real-time Solana DEX volume anomalies for the next 12 hours",
            "agent_card_secret_key_hex": ephemeral_hex,
            "simulate_hallucination": False,
        },
    )
    assert safe_resp.status_code == 200, f"Agent safe unlock failed: {safe_resp.text}"
    safe = safe_resp.json()
    print(f"  -> Agent Decision        : {safe['agent_decision']}")
    print(f"  -> On-Chain Status       : {safe['onchain_status']}")
    print(f"  -> Unlock Tx Signature   : {safe['tx_signature']}")
    print(f"  -> Explorer URL          : {safe['explorer_url']}")
    print(f"  -> EntitlementPass PDA   : {safe['entitlement_pda']}")
    assert safe["onchain_status"] == "UNLOCKED"

    # Verify EntitlementPass PDA directly via Verifier endpoint
    ent_resp = client.get(f"/api/v1/entitlements/{ephemeral_pub}/{merchant_pub}/analytics-24h")
    assert ent_resp.status_code == 200, f"Entitlement check failed: {ent_resp.text}"
    ent = ent_resp.json()
    print(
        f"  -> Verifier SDK Result   : active={ent['active']}, valid={ent['valid']}, "
        f"tier={ent['tier']}, feature_tag={ent['feature_tag']}, expires_at={ent['expires_at']}"
    )
    assert ent["active"] is True
    assert ent["valid"] is True
    assert ent["feature_tag"] == "feat:analytics_pro"

    # -------------------------------------------------------------------------
    # Step F: Gasless `close_card` & Refund Remaining $4.25 Mock-USDC
    # -------------------------------------------------------------------------
    print("\n[Step F] Closing TempCardAccount & Refunding Remaining $4.25 USDC via Relayer ...")
    close_ix = build_close_card_ix(
        payer=relayer_pub,
        owner=ephemeral_pub,
        usdc_mint=usdc_mint,
        refund_token_account=refund_ata,
        program_id=program_id,
    )
    close_b64 = build_partial_b64_tx(close_ix, relayer_pub, ephemeral_kp, rpc)
    relay_close_resp = client.post("/api/v1/relay", json={"transaction_base64": close_b64})
    assert relay_close_resp.status_code == 200, f"Relay close failed: {relay_close_resp.text}"
    relay_close = relay_close_resp.json()
    print(f"  -> Relay Status          : {relay_close['status']} ({relay_close['instruction_type']})")
    print(f"  -> Close Tx Signature    : {relay_close['tx_signature']}")
    print(f"  -> Explorer URL          : {relay_close['explorer_url']}")

    card_after_resp = client.get(f"/api/v1/cards/{ephemeral_pub}")
    assert card_after_resp.status_code == 200
    card_after = card_after_resp.json()
    print(
        f"  -> Final TempCard State  : Balance={card_after['balance_display']} "
        f"({card_after['balance_usdc']}), is_active={card_after['is_active']}"
    )
    assert card_after["is_active"] is False
    assert card_after["balance_usdc"] == 0

    print("\n" + "=" * 76)
    print("ALL 6 LIVE DEVNET E2E STEPS (A -> F) PASSED 100%!")
    print("=" * 76)


if __name__ == "__main__":
    main()
