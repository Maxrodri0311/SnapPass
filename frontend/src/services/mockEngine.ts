// ============================================================================
// SnapPass — Stateful In-Browser Mock Engine (100% Fidelity to API_SPEC.md)
// Allows Hour-0 Frontend testing and offline judge sandboxing before Devnet sync
// ============================================================================

import {
  AgentAutoUnlockRequest,
  AgentAutoUnlockResponse,
  EntitlementResponse,
  MintVoucherRequest,
  MintVoucherResponse,
  ProtocolConfigResponse,
  RelayTransactionResponse,
  TempCardResponse,
} from '../types/api';
import { sha256Hex } from './solanaTxBuilder';

const MOCK_STATE_STORAGE_KEY = 'snappass_mock_state_v1';

interface MockVoucherRecord {
  secret_code: string;
  voucher_hash_hex: string;
  voucher_pda: string;
  amount_usdc: number;
  expires_at: number;
  is_claimed: boolean;
}

interface MockState {
  vouchers: Record<string, MockVoucherRecord>;
  cards: Record<string, TempCardResponse>;
  entitlements: Record<string, EntitlementResponse>;
}

export const MOCK_PROTOCOL_CONFIG: ProtocolConfigResponse = {
  network: 'devnet',
  rpc_url: 'https://api.devnet.solana.com',
  program_id: '9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv',
  usdc_mint: '97RkWMrviy4exQQ2dezy1VGrFaQLep1iwGgKoMkUixLs',
  protocol_config_pda: '6QzjKtREDz1rtvQDApAS4m3SvhjmXiiPm6QiSznU6ZAG',
  vault_token_pda: 'C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg',
  relayer_pubkey: '2qoPLfHtnu6wmqhLPLBVCwHkNadWHtHg8wd9mqs96QT9',
  merchant_pubkey: 'AVxrvxEs4MmyoYKLhxP1PFG3NdYpvwX4cQ4tFFCHAwd4',
  merchant_treasury_token: '2X6WTnAQFm8xYpgDXZSqdsGfCh6GPA7ZUWNpSerSyqYu',
  demo_refund_token_account: '3pgVZ2jZNfodWH1sVow2wcjGfLduRH5xXKU7QTdwXXMY',
  plans: [
    {
      plan_id: 'analytics-24h',
      tier: 'PRO',
      feature_tag: 'feat:analytics_pro',
      title: 'Real-Time On-Chain Analytics Pro',
      price_usdc: 750000,
      price_display: '$0.75',
      duration_secs: 86400,
      duration_display: '24 Hours',
      plan_pda: 'GYXgMMCGDKasdieSW6fZR7obZCvEwbATNSrXSe2yLeJJ',
    },
    {
      plan_id: 'ai-copilot-7d',
      tier: 'PRO',
      feature_tag: 'feat:ai_copilot',
      title: 'Autonomous AI Copilot Module',
      price_usdc: 1500000,
      price_display: '$1.50',
      duration_secs: 604800,
      duration_display: '7 Days',
      plan_pda: 'HkJizio3kswi4k2zmgJqvUHfkyCSdPVppYys5YD2WrmT',
    },
    {
      plan_id: 'pro-bundle-30d',
      tier: 'ENTERPRISE',
      feature_tag: 'feat:pro_bundle',
      title: 'Full Suite Enterprise Bundle',
      price_usdc: 3000000,
      price_display: '$3.00',
      duration_secs: 2592000,
      duration_display: '30 Days',
      plan_pda: 'HPAmpZrW9DuLmPbH3DKGFGsNV71ucuMFiHqT1E6XQPFt',
    },
  ],
};

function loadMockState(): MockState {
  try {
    const raw = localStorage.getItem(MOCK_STATE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore corrupt mock state
  }
  return {
    vouchers: {},
    cards: {},
    entitlements: {},
  };
}

function saveMockState(state: MockState): void {
  localStorage.setItem(MOCK_STATE_STORAGE_KEY, JSON.stringify(state));
}

export function resetMockState(): void {
  localStorage.removeItem(MOCK_STATE_STORAGE_KEY);
}

function randomBase58(len: number): string {
  const alphabet =
    '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let out = '';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < len; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function formatUsdc(baseUnits: number): string {
  return `$${(baseUnits / 1_000_000).toFixed(2)}`;
}

function fakePda(prefix: string, seed: string): string {
  const cleaned = seed.replace(/[^1-9A-HJ-NP-Za-km-z]/g, 'X');
  return `${prefix}${cleaned}`.padEnd(44, '1').slice(0, 44);
}

export async function mockMintVoucher(
  req?: MintVoucherRequest
): Promise<MintVoucherResponse> {
  const amountUsdc = req?.amount_usdc ?? 5_000_000;
  const ttlSecs = req?.ttl_secs ?? 86400;
  const nowSec = Math.floor(Date.now() / 1000);
  const expiresAt = nowSec + ttlSecs;

  const partA = randomBase58(4).toUpperCase();
  const partB = randomBase58(4).toUpperCase();
  const secretCode = `SNAP-2026-${partA}-${partB}`;
  const voucherHashHex = await sha256Hex(secretCode);
  const voucherPda = fakePda('VchPDA', partA + partB);
  const txSig = `5KtPn1${randomBase58(58)}`;

  const state = loadMockState();
  state.vouchers[secretCode] = {
    secret_code: secretCode,
    voucher_hash_hex: voucherHashHex,
    voucher_pda: voucherPda,
    amount_usdc: amountUsdc,
    expires_at: expiresAt,
    is_claimed: false,
  };
  saveMockState(state);

  return {
    secret_code: secretCode,
    voucher_hash_hex: voucherHashHex,
    voucher_pda: voucherPda,
    amount_usdc: amountUsdc,
    amount_display: `${formatUsdc(amountUsdc)} USDC`,
    expires_at: expiresAt,
    tx_signature: txSig,
    explorer_url: `https://explorer.solana.com/tx/${txSig}?cluster=devnet`,
  };
}

export function mockGetCard(ownerPubkey: string): TempCardResponse {
  const state = loadMockState();
  const existing = state.cards[ownerPubkey];
  const nowSec = Math.floor(Date.now() / 1000);

  if (existing) {
    const isExpired = existing.expires_at > 0 && nowSec > existing.expires_at;
    return {
      ...existing,
      is_expired: isExpired,
      balance_display: formatUsdc(existing.balance_usdc),
      spending_limit_display: formatUsdc(existing.spending_limit_usdc),
    };
  }

  return {
    exists: false,
    pda: fakePda('CrdPDA', ownerPubkey.slice(0, 12)),
    owner: ownerPubkey,
    balance_usdc: 0,
    balance_display: '$0.00',
    spending_limit_usdc: 0,
    spending_limit_display: '$0.00',
    expires_at: 0,
    is_active: false,
    is_expired: false,
  };
}

export function mockGetEntitlement(
  payerWallet: string,
  merchant: string,
  planId: string
): EntitlementResponse {
  const state = loadMockState();
  const key = `${payerWallet}:${merchant}:${planId}`;
  const existing = state.entitlements[key];
  const nowSec = Math.floor(Date.now() / 1000);

  if (existing) {
    const valid = existing.active && existing.expires_at > nowSec;
    return {
      ...existing,
      valid,
    };
  }

  const pda = fakePda('EntPDA', `${payerWallet.slice(0, 6)}${planId}`);
  return {
    active: false,
    valid: false,
    payer_wallet: payerWallet,
    merchant,
    plan_id: planId,
    tier: '',
    feature_tag: '',
    expires_at: 0,
    receipt_hash:
      '0000000000000000000000000000000000000000000000000000000000000000',
    pda,
    explorer_url: `https://explorer.solana.com/address/${pda}?cluster=devnet`,
  };
}

export async function mockClaimVoucherToCard(params: {
  ownerPubkey: string;
  secretCode: string;
  spendingLimitUsdc: number;
  cardTtlSecs: number;
}): Promise<RelayTransactionResponse> {
  const { ownerPubkey, secretCode, spendingLimitUsdc, cardTtlSecs } = params;
  const trimmed = secretCode.trim();
  if (!trimmed) {
    throw new Error('InvalidSecretCode: Please enter a valid voucher code.');
  }

  const state = loadMockState();
  const nowSec = Math.floor(Date.now() / 1000);
  let voucher = state.vouchers[trimmed];

  // If user typed a custom SNAP-2026-* code directly in mock mode, auto-seed $5.00
  if (!voucher) {
    const voucherHashHex = await sha256Hex(trimmed);
    voucher = {
      secret_code: trimmed,
      voucher_hash_hex: voucherHashHex,
      voucher_pda: fakePda('VchPDA', trimmed.slice(-8)),
      amount_usdc: 5_000_000,
      expires_at: nowSec + 86400,
      is_claimed: false,
    };
  }

  if (voucher.is_claimed) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1771 (VoucherAlreadyClaimed)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'VoucherAlreadyClaimed';
    throw err;
  }

  if (nowSec > voucher.expires_at) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1772 (VoucherExpired)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'VoucherExpired';
    throw err;
  }

  voucher.is_claimed = true;
  state.vouchers[trimmed] = voucher;

  const existingCard = state.cards[ownerPubkey];
  const prevBalance =
    existingCard && existingCard.is_active ? existingCard.balance_usdc : 0;
  const newBalance = prevBalance + voucher.amount_usdc;
  const expiresAt = nowSec + cardTtlSecs;

  state.cards[ownerPubkey] = {
    exists: true,
    pda: fakePda('CrdPDA', ownerPubkey.slice(0, 12)),
    owner: ownerPubkey,
    balance_usdc: newBalance,
    balance_display: formatUsdc(newBalance),
    spending_limit_usdc: spendingLimitUsdc,
    spending_limit_display: formatUsdc(spendingLimitUsdc),
    expires_at: expiresAt,
    is_active: true,
    is_expired: false,
  };

  saveMockState(state);

  const txSig = `4ClmTx${randomBase58(58)}`;
  return {
    status: 'confirmed',
    instruction_type: 'claim_voucher_to_card',
    tx_signature: txSig,
    explorer_url: `https://explorer.solana.com/tx/${txSig}?cluster=devnet`,
  };
}

export async function mockUnlockPlan(params: {
  ownerPubkey: string;
  planId: string;
}): Promise<RelayTransactionResponse> {
  const { ownerPubkey, planId } = params;
  const state = loadMockState();
  const nowSec = Math.floor(Date.now() / 1000);

  const card = state.cards[ownerPubkey];
  if (!card || !card.exists || !card.is_active) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1773 (CardInactive)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'CardInactive';
    throw err;
  }

  if (nowSec > card.expires_at) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1774 (CardExpired)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'CardExpired';
    throw err;
  }

  const plan = MOCK_PROTOCOL_CONFIG.plans.find((p) => p.plan_id === planId);
  if (!plan) {
    throw new Error(`Unknown plan_id: ${planId}`);
  }

  if (plan.price_usdc > card.spending_limit_usdc) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1775 (ExceedsSpendingLimit)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'ExceedsSpendingLimit';
    throw err;
  }

  if (card.balance_usdc < plan.price_usdc) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1776 (InsufficientCardBalance)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'InsufficientCardBalance';
    throw err;
  }

  card.balance_usdc -= plan.price_usdc;
  card.balance_display = formatUsdc(card.balance_usdc);
  state.cards[ownerPubkey] = card;

  const merchant = MOCK_PROTOCOL_CONFIG.merchant_pubkey;
  const entKey = `${ownerPubkey}:${merchant}:${planId}`;
  const prevEnt = state.entitlements[entKey];
  const baseExpiry =
    prevEnt && prevEnt.active && prevEnt.expires_at > nowSec
      ? prevEnt.expires_at
      : nowSec;
  const newExpiresAt = baseExpiry + plan.duration_secs;
  const receiptHash = await sha256Hex(
    `${ownerPubkey}:${planId}:${Date.now()}`
  );
  const entPda = fakePda('EntPDA', `${ownerPubkey.slice(0, 6)}${planId}`);

  state.entitlements[entKey] = {
    active: true,
    valid: true,
    payer_wallet: ownerPubkey,
    merchant,
    plan_id: plan.plan_id,
    tier: plan.tier,
    feature_tag: plan.feature_tag,
    expires_at: newExpiresAt,
    receipt_hash: receiptHash,
    pda: entPda,
    explorer_url: `https://explorer.solana.com/address/${entPda}?cluster=devnet`,
  };

  saveMockState(state);

  const txSig = `4UnlTx${randomBase58(58)}`;
  return {
    status: 'confirmed',
    instruction_type: 'unlock_plan',
    tx_signature: txSig,
    explorer_url: `https://explorer.solana.com/tx/${txSig}?cluster=devnet`,
  };
}

export async function mockCloseCard(params: {
  ownerPubkey: string;
}): Promise<RelayTransactionResponse> {
  const { ownerPubkey } = params;
  const state = loadMockState();
  const card = state.cards[ownerPubkey];

  if (!card || !card.exists || !card.is_active) {
    const err = new Error(
      'ONCHAIN_SIMULATION_FAILED: Custom program error: 0x1773 (CardInactive)'
    ) as Error & { errorCode?: string };
    err.errorCode = 'CardInactive';
    throw err;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  card.balance_usdc = 0;
  card.balance_display = '$0.00';
  card.is_active = false;
  card.expires_at = nowSec;
  state.cards[ownerPubkey] = card;
  saveMockState(state);

  const txSig = `4ClsTx${randomBase58(58)}`;
  return {
    status: 'confirmed',
    instruction_type: 'close_card',
    tx_signature: txSig,
    explorer_url: `https://explorer.solana.com/tx/${txSig}?cluster=devnet`,
  };
}

export async function mockAgentAutoUnlock(
  req: AgentAutoUnlockRequest,
  ownerPubkey?: string
): Promise<AgentAutoUnlockResponse> {
  const state = loadMockState();
  const card = ownerPubkey ? state.cards[ownerPubkey] : undefined;
  const cardLimit =
    card && card.exists && card.is_active
      ? card.spending_limit_usdc
      : 1_500_000;

  if (req.simulate_hallucination) {
    return {
      agent_decision: `Attempted to purchase 'pro-bundle-30d' ($3.00 USDC) exceeding card spending_limit (${formatUsdc(
        cardLimit
      )} USDC).`,
      selected_plan_id: 'pro-bundle-30d',
      price_usdc: 3_000_000,
      card_spending_limit_usdc: cardLimit,
      onchain_status: 'BLOCKED_BY_SMART_CONTRACT',
      error_code: 'ExceedsSpendingLimit',
      program_log:
        'AnchorError thrown in programs/snappass/src/lib.rs: ExceedsSpendingLimit. Error Number: 6005. Error Message: Plan price exceeds temporary card spending limit.',
    };
  }

  // If user has an active card with >= $0.75 and limit >= $0.75, also unlock analytics-24h in mock state
  if (
    ownerPubkey &&
    card &&
    card.exists &&
    card.is_active &&
    card.balance_usdc >= 750_000 &&
    card.spending_limit_usdc >= 750_000
  ) {
    await mockUnlockPlan({ ownerPubkey, planId: 'analytics-24h' });
  }

  const txSig = `3AgntTx${randomBase58(57)}`;
  const entPda = fakePda(
    'EntPDA',
    `${(ownerPubkey || 'AgntPub').slice(0, 6)}analytics-24h`
  );

  return {
    agent_decision: `Selected 'analytics-24h' ($0.75 USDC) matching 'feat:analytics_pro'. Within card spending_limit (${formatUsdc(
      cardLimit
    )} USDC).`,
    selected_plan_id: 'analytics-24h',
    price_usdc: 750_000,
    card_spending_limit_usdc: cardLimit,
    onchain_status: 'UNLOCKED',
    tx_signature: txSig,
    explorer_url: `https://explorer.solana.com/tx/${txSig}?cluster=devnet`,
    entitlement_pda: entPda,
  };
}
