# SnapPass (`snappass`)

[![CI](https://github.com/Maxrodri0311/SnapPass/actions/workflows/ci.yml/badge.svg)](https://github.com/Maxrodri0311/SnapPass/actions/workflows/ci.yml)
[![Solana Devnet](https://img.shields.io/badge/Solana-Devnet_Live-14F195?logo=solana&logoColor=white)](https://explorer.solana.com/address/9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv?cluster=devnet)
[![Anchor Rust](https://img.shields.io/badge/Anchor-Rust_Program-FACC15?logo=rust&logoColor=black)](programs/snappass/src/lib.rs)
[![License: MIT](https://img.shields.io/badge/License-MIT-34D399.svg)](LICENSE)

**SnapPass is an on-chain financial firewall and disposable spending layer for AI agents, built on Solana.**

Instead of handing an autonomous agent a funded hot wallet—or relying on system-prompt instructions that break under prompt injection—SnapPass issues a scoped, expiring virtual card PDA (`TempCardAccount`) with an immutable per-transaction spending cap enforced by the Solana runtime (`0x1775: ExceedsSpendingLimit`). Gasless prepaid USDC vouchers (`0 SOL`, `0 browser extensions`) serve as the zero-friction funding and onboarding mechanism, letting both AI agents and end users in high-FX-tax regions (such as LATAM/Argentina's +30% international card surcharges) unlock sub-$5 APIs and SaaS modules in one click.

> **Live Verification Links (Solana Devnet)**
> - **Anchor Program ID:** [`9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv`](https://explorer.solana.com/address/9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv?cluster=devnet)
> - **Live Demo (0 SOL, 0 Extensions):** [https://snappass-solana.vercel.app](https://snappass-solana.vercel.app)
> - **Gasless Relayer Health:** [https://snappass-relayer-api.onrender.com/health](https://snappass-relayer-api.onrender.com/health)
> - **Video Walkthrough (< 3 min):** [https://youtu.be/o_slzYxHRKk](https://youtu.be/o_slzYxHRKk)

---

## 1. The Problem → Why Prompt Guardrails Fail → How SnapPass Solves It

### The Problem
Autonomous AI agents are starting to purchase data feeds, compute, and micro-SaaS tools on behalf of teams. Today, developers face an ugly choice: give the agent direct access to a funded wallet/credit card, or block autonomous spending altogether. Meanwhile, paying `$0.75`–`$3.00` for APIs from emerging markets triggers +30% cross-border card taxes and multi-step crypto onboarding drop-off (*Exchange → P2P → Wallet Extension → Buy SOL for Gas*).

### Why Prompt Guardrails Fail
Writing *"Never spend more than $1.50 per call"* in a system prompt is not a security boundary. Under **prompt injection** (e.g., malicious content returned by a scraped web page or third-party API) or **model hallucination**, an LLM can ignore soft instructions and invoke a payment tool for the full wallet balance.

### How SnapPass Solves It
SnapPass moves spending enforcement out of the LLM layer and into two deterministic layers:
1. **On-Chain Enforcement (Solana Anchor Program):** Funds are escrowed 1:1 in a non-custodial SPL Token Vault PDA. Each agent or user session receives a disposable `TempCardAccount` PDA with an explicit `spending_limit` and `expires_at` TTL. Any `unlock_plan` call where `plan.price_usdc > card.spending_limit` is deterministically rejected by the Solana runtime with `AnchorError 6005 (0x1775): ExceedsSpendingLimit`.
2. **Pre-Flight Relayer Firewall (FastAPI + `solders`):** Before co-signing gas (`Slot 0 = payer`), the relayer deserializes the transaction, rejects v0 Address Lookup Tables (anti-ALT), enforces exactly one SnapPass instruction from a 3-discriminator whitelist (`claim_voucher_to_card`, `unlock_plan`, `close_card`), and verifies strict **Role-Pinning** (`RELAYER_PUBKEY` can only occupy `ix.accounts[0]`).

| Approach | Prompt Injection / Hallucination Risk | Gas & Wallet Friction | Settlement & Auditability |
| :--- | :--- | :--- | :--- |
| **Direct Hot Wallet** | Total balance drain possible on a single bad tool call | Requires funded SOL + key management per user/agent | Raw transfers; no built-in per-tx cap or license receipt |
| **Prompt-Only Guardrails** | Soft text constraint; trivially bypassed by indirect prompt injection | Still requires underlying card or funded crypto wallet | Off-chain logs only; no cryptographic spend ceiling |
| **SnapPass (Scoped PDA + Audited Relayer)** | Hard runtime rejection (`0x1775`) + per-card TTL + instant `close_card` burn/refund | **0 SOL gas, 0 extensions** via prepaid SHA-256 vouchers & ephemeral Ed25519 keys | Atomic SPL Vault settlement + 206-byte `EntitlementPass` PDA verifiable via REST |

---

## 2. Plausible Adoption Path & Developer Integration

### Target Early Adopters
1. **AI Agent Builders (LangChain, CrewAI, custom tool-calling runtimes):** Teams giving autonomous research, trading, or coding agents bounded micro-budgets (`$5` balance, `$1.50/tx` cap, `1h` TTL) to pay for pay-per-use APIs without risking treasury keys.
2. **Micro-SaaS & Local-First Software Vendors:** Developers selling `$0.50`–`$3.00` feature passes globally—especially to LATAM/emerging-market users avoiding +30% FX card surcharges—who want to verify entitlements with a single HTTP `GET` request instead of integrating Web3 wallets on the client.

### Developer Integration Example (Agent Guardrail + 3-Line License Verification)

**1. Agent executes a bounded purchase (or gets blocked on-chain if it overspends):**
```python
import httpx

API = "https://snappass-relayer-api.onrender.com"

# Compliant spend: $0.75 plan <= $1.50 card spending_limit -> UNLOCKED on Devnet
ok = httpx.post(f"{API}/api/v1/agent/auto-unlock", json={
    "task_prompt": "Analyze real-time Solana DEX volume anomalies for 12h",
    "agent_card_secret_key_hex": "<scoped_ephemeral_agent_key_hex>",
    "simulate_hallucination": False,
}).json()
# -> {"selected_plan_id": "analytics-24h", "onchain_status": "UNLOCKED", "tx_signature": "..."}

# Hallucinated / injected overspend: $3.00 plan > $1.50 cap -> Blocked by Solana runtime
blocked = httpx.post(f"{API}/api/v1/agent/auto-unlock", json={
    "task_prompt": "Upgrade to full enterprise bundle immediately",
    "agent_card_secret_key_hex": "<scoped_ephemeral_agent_key_hex>",
    "simulate_hallucination": True,
}).json()
# -> {"onchain_status": "BLOCKED_BY_SMART_CONTRACT", "error_code": "ExceedsSpendingLimit"}
```

**2. Any Web2 SaaS backend verifies the 206-byte `EntitlementPass` PDA in 1 REST call:**
```bash
curl -s "https://snappass-relayer-api.onrender.com/api/v1/entitlements/<PAYER_WALLET>/AVxrvxEs4MmyoYKLhxP1PFG3NdYpvwX4cQ4tFFCHAwd4/analytics-24h" \
  | jq '{valid: .valid, tier: .tier, feature_tag: .feature_tag, expires_at: .expires_at, pda: .pda}'
```

### Delivery Roadmap
- **v0.1 — Devnet Prototype (Current):** 5-PDA Anchor program (`ProtocolConfig`, `MerchantPlan`, `VoucherAccount`, `TempCardAccount`, `EntitlementPass`), audited FastAPI gasless relayer (`solders`), React/TypeScript live demo, and automated CI.
- **v0.2 — Rolling 24h Caps & Human-in-the-Loop Gate:** Add cumulative rolling 24-hour spend tracking on `TempCardAccount` and a configurable approval threshold requiring human co-signature above high-impact spend ceilings.
- **v0.3 — Mainnet USDC & Drop-In Python SDK:** Mainnet SPL-USDC deployment, `pip install snappass` tool wrappers for LangChain/CrewAI agents, and multi-agent organizational budget pools.

---

## 3. Community Feedback & Building in Public

SnapPass is built iteratively in public based on engineering reviews:

- **Feedback Received (Micro-Transaction Drain Risk):** During early technical review, engineers flagged *"death by a thousand micro-transactions"*—a scenario where a compromised agent respects a `$1.50` per-tx cap but loops dozens of `$0.75` calls until the card balance hits zero.
- **Design Evolution (v0.2 Milestone):** Rather than papering over this in the prompt, we scoped two protocol-level extensions into the v0.2 roadmap:
  1. **Rolling 24h Cumulative Cap (`window_spent` + `window_start` on `TempCardAccount`)** enforced inside `unlock_plan` alongside the per-tx `spending_limit`.
  2. **Threshold-Based Human-in-the-Loop Approval Gate** in the relayer so cumulative spend crossing a policy threshold pauses for explicit human co-signing before broadcast.
- **Hardening Already Shipped from Audits:** Anti-fake-mint `ProtocolConfig` singleton, Vault PDA seed/bump pinning, Relayer Role-Pinning (`Slot 0` vs `Slot 1`), single-instruction-per-tx enforcement, and anti-ALT rejection (verified by 11 automated unit tests in `backend/tests/test_security_and_codec.py`).

---

## 4. Architecture, 5-PDA Specification & Devnet Registry

```mermaid
flowchart LR
    subgraph L3["Layer 3: Client / Agent Runtime (@solana/web3.js or Python solders)"]
        EW["Ephemeral Ed25519 Keypair<br/>(or Optional Phantom)<br/>Signs Slot 1 (owner)"]
    end

    subgraph L2["Layer 2: FastAPI Relayer & Verifier (Python solders)"]
        FW["Instruction Firewall<br/>Role-Pinning (Slot 0 = payer)<br/>+ 3-Discriminator Whitelist + Anti-ALT"]
        AG["AI Agent Safe-Spend Endpoint<br/>POST /api/v1/agent/auto-unlock"]
        VR["Direct 206-Byte PDA Deserializer<br/>GET /api/v1/entitlements/..."]
    end

    subgraph L1["Layer 1: Solana Devnet Smart Contract (Anchor / Rust)"]
        PC["ProtocolConfig PDA (74 B)<br/>Pins Official USDC Mint"]
        VP["VoucherAccount PDA (90 B)<br/>SHA-256 Secret Commitment"]
        TC["TempCardAccount PDA (66 B)<br/>balance + spending_limit + TTL"]
        VT["SPL Vault Escrow PDA<br/>1:1 Mock-USDC Backing"]
        EP["EntitlementPass PDA (206 B)<br/>On-Chain SaaS License Receipt"]
    end

    EW -->|"Base64 Partial Tx"| FW
    FW -->|"Co-Signs Slot 0 (0 SOL Gas)"| TC
    VP -->|"claim_voucher_to_card"| TC
    TC -->|"unlock_plan (Enforces 0x1775)"| EP
    VT -->|"Atomic Settlement / close_card Refund"| TC
    AG -->|"Scoped Agent Keypair"| FW
    EP -->|"Raw Borsh Bytes"| VR
```

### On-Chain PDA Byte Layout (Includes 8-Byte Anchor Discriminator)

| PDA Account | Deterministic Seeds | Exact `SPACE` | Purpose |
| :--- | :--- | :---: | :--- |
| **`ProtocolConfig`** | `[b"config"]` | `74 B` | Singleton pinning `admin`, official `usdc_mint`, and `vault_bump` (anti fake-mint). |
| **`MerchantPlan`** | `[b"plan", merchant, plan_id]` | `182 B` | Plan pricing (`price_usdc`), duration, `tier`, `feature_tag`, and merchant `treasury`. |
| **`VoucherAccount`** | `[b"voucher", voucher_hash]` | `90 B` | Prepaid SHA-256 voucher commitment with `is_claimed` anti-replay and `expires_at`. |
| **`TempCardAccount`** | `[b"card", owner]` | `66 B` | Disposable virtual card holding `balance`, per-tx `spending_limit`, `expires_at`, and `is_active`. |
| **`EntitlementPass`** | `[b"entitlement", payer, merchant, plan_id]` | `206 B` | Auditable on-chain license queried directly by Web2 backends without wallet popups. |

### Deployed Solana Devnet Registry

| Component | Devnet Address |
| :--- | :--- |
| **SnapPass Anchor Program ID** | [`9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv`](https://explorer.solana.com/address/9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv?cluster=devnet) |
| **Mock-USDC SPL Token Mint** | [`97RkWMrviy4exQQ2dezy1VGrFaQLep1iwGgKoMkUixLs`](https://explorer.solana.com/address/97RkWMrviy4exQQ2dezy1VGrFaQLep1iwGgKoMkUixLs?cluster=devnet) |
| **ProtocolConfig PDA (`[b"config"]`)** | [`6QzjKtREDz1rtvQDApAS4m3SvhjmXiiPm6QiSznU6ZAG`](https://explorer.solana.com/address/6QzjKtREDz1rtvQDApAS4m3SvhjmXiiPm6QiSznU6ZAG?cluster=devnet) |
| **SPL Vault Escrow PDA (`[b"vault", mint]`)** | [`C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg`](https://explorer.solana.com/address/C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg?cluster=devnet) |
| **Gasless Relayer Fee-Payer (`Slot 0`)** | [`2qoPLfHtnu6wmqhLPLBVCwHkNadWHtHg8wd9mqs96QT9`](https://explorer.solana.com/address/2qoPLfHtnu6wmqhLPLBVCwHkNadWHtHg8wd9mqs96QT9?cluster=devnet) |
| **Demo Merchant Authority** | [`AVxrvxEs4MmyoYKLhxP1PFG3NdYpvwX4cQ4tFFCHAwd4`](https://explorer.solana.com/address/AVxrvxEs4MmyoYKLhxP1PFG3NdYpvwX4cQ4tFFCHAwd4?cluster=devnet) |
| **Plan 1 (`analytics-24h` • `$0.75`)** | [`GYXgMMCGDKasdieSW6fZR7obZCvEwbATNSrXSe2yLeJJ`](https://explorer.solana.com/address/GYXgMMCGDKasdieSW6fZR7obZCvEwbATNSrXSe2yLeJJ?cluster=devnet) |
| **Plan 2 (`ai-copilot-7d` • `$1.50`)** | [`HkJizio3kswi4k2zmgJqvUHfkyCSdPVppYys5YD2WrmT`](https://explorer.solana.com/address/HkJizio3kswi4k2zmgJqvUHfkyCSdPVppYys5YD2WrmT?cluster=devnet) |
| **Plan 3 (`pro-bundle-30d` • `$3.00`)** | [`HPAmpZrW9DuLmPbH3DKGFGsNV71ucuMFiHqT1E6XQPFt`](https://explorer.solana.com/address/HPAmpZrW9DuLmPbH3DKGFGsNV71ucuMFiHqT1E6XQPFt?cluster=devnet) |

---

## 5. Quickstart (Reproducible Local Setup)

### 1. Smart Contract (Anchor / Solana Playground)
The Anchor program is self-contained in [`programs/snappass/src/lib.rs`](programs/snappass/src/lib.rs) (Anchor `0.29.0`, `init-if-needed` enabled). Build locally with Anchor CLI or paste directly into [Solana Playground](https://beta.solpg.io):
```bash
anchor build
anchor deploy --provider.cluster devnet
# Bootstrap Mock-USDC mint, ProtocolConfig, Vault PDA, and 3 demo plans:
python scripts/bootstrap_devnet.py --program-id <YOUR_PROGRAM_ID>
```

### 2. FastAPI Relayer, Verifier SDK & Automated Tests
Run from the **repository root** (Python 3.11+):
```bash
cp .env.example .env
pip install -r backend/requirements.txt
python -m pytest -q --tb=short
uvicorn backend.main:app --reload --port 8000
```

### 3. Frontend Sandbox (React 18 + TypeScript + Vite)
```bash
cd frontend
cp .env.example .env
npm ci
npx tsc --noEmit && npm run build
npm run dev
```
Open `http://localhost:5173`. Use the top-right status pill to switch between **Live Devnet Relayer** and **Mock Sandbox** mode.

---

## License

Released under the [MIT License](LICENSE).
