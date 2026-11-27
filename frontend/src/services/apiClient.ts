// ============================================================================
// SnapPass — Unified Service Adapter (Dual Transport: Mock Sandbox vs Live FastAPI)
// Strictly implements the endpoints defined in .planning/API_SPEC.md
// Includes robust [object Object]-proof error extraction & AI Protocol Assistant
// ============================================================================

import { PublicKey, Transaction } from '@solana/web3.js';
import { getApiBaseUrl, isMockModeEnabled } from '../config/env';
import {
  AgentAutoUnlockRequest,
  AgentAutoUnlockResponse,
  AssistantAskRequest,
  AssistantAskResponse,
  EntitlementResponse,
  MintVoucherRequest,
  MintVoucherResponse,
  ProtocolConfigResponse,
  RelayTransactionResponse,
  TempCardResponse,
} from '../types/api';
import {
  MOCK_PROTOCOL_CONFIG,
  mockAgentAutoUnlock,
  mockClaimVoucherToCard,
  mockCloseCard,
  mockGetCard,
  mockGetEntitlement,
  mockMintVoucher,
  mockUnlockPlan,
} from './mockEngine';
import {
  buildClaimVoucherPartialTx,
  buildCloseCardPartialTx,
  buildUnlockPlanPartialTx,
} from './solanaTxBuilder';

export interface ParsedApiError {
  message: string;
  errorCode?: string;
  programLog?: string;
}

/**
 * Guarantees that nested FastAPI / Pydantic / Solana RPC error objects
 * NEVER render as "[object Object]" in the UI.
 */
export function extractApiErrorMessage(payload: unknown): ParsedApiError {
  if (!payload) {
    return { message: 'Unknown network or protocol error occurred.' };
  }

  if (typeof payload === 'string') {
    return { message: payload };
  }

  if (payload instanceof Error) {
    const anyErr = payload as Error & {
      errorCode?: string;
      programLog?: string;
      detail?: unknown;
    };
    if (anyErr.detail !== undefined) {
      const inner = extractApiErrorMessage(anyErr.detail);
      return {
        message: inner.message,
        errorCode: anyErr.errorCode || inner.errorCode,
        programLog: anyErr.programLog || inner.programLog,
      };
    }
    if (
      anyErr.message &&
      anyErr.message !== '[object Object]' &&
      !anyErr.message.includes('[object Object]')
    ) {
      return {
        message: anyErr.message,
        errorCode: anyErr.errorCode,
        programLog: anyErr.programLog,
      };
    }
  }

  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    const topErrorCode =
      typeof obj.error_code === 'string'
        ? obj.error_code
        : typeof obj.errorCode === 'string'
        ? obj.errorCode
        : undefined;
    const topProgramLog =
      typeof obj.program_log === 'string'
        ? obj.program_log
        : typeof obj.programLog === 'string'
        ? obj.programLog
        : undefined;

    if (obj.detail !== undefined) {
      if (typeof obj.detail === 'string') {
        return {
          message: obj.detail,
          errorCode: topErrorCode,
          programLog: topProgramLog,
        };
      }

      if (Array.isArray(obj.detail)) {
        const joined = obj.detail
          .map((item) => {
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object') {
              const rec = item as Record<string, unknown>;
              const loc = Array.isArray(rec.loc) ? rec.loc.join('.') : '';
              const msg =
                typeof rec.msg === 'string'
                  ? rec.msg
                  : typeof rec.message === 'string'
                  ? rec.message
                  : JSON.stringify(rec);
              return loc ? `${loc}: ${msg}` : msg;
            }
            return String(item);
          })
          .join(' | ');
        return {
          message: joined || 'Validation error in request payload.',
          errorCode: topErrorCode,
          programLog: topProgramLog,
        };
      }

      if (typeof obj.detail === 'object' && obj.detail !== null) {
        const detailObj = obj.detail as Record<string, unknown>;
        const nestedErrorCode =
          typeof detailObj.error_code === 'string'
            ? detailObj.error_code
            : typeof detailObj.errorCode === 'string'
            ? detailObj.errorCode
            : topErrorCode;
        const nestedProgramLog =
          typeof detailObj.program_log === 'string'
            ? detailObj.program_log
            : typeof detailObj.programLog === 'string'
            ? detailObj.programLog
            : topProgramLog;
        const nestedMsg =
          typeof detailObj.message === 'string'
            ? detailObj.message
            : typeof detailObj.detail === 'string'
            ? detailObj.detail
            : typeof detailObj.error === 'string'
            ? detailObj.error
            : undefined;

        if (nestedMsg) {
          const formatted =
            nestedErrorCode && !nestedMsg.includes(nestedErrorCode)
              ? `[${nestedErrorCode}] ${nestedMsg}`
              : nestedMsg;
          return {
            message: formatted,
            errorCode: nestedErrorCode,
            programLog: nestedProgramLog,
          };
        }

        try {
          return {
            message: JSON.stringify(detailObj),
            errorCode: nestedErrorCode,
            programLog: nestedProgramLog,
          };
        } catch {
          return {
            message: 'On-chain simulation or relayer validation error.',
            errorCode: nestedErrorCode,
            programLog: nestedProgramLog,
          };
        }
      }
    }

    if (typeof obj.message === 'string' && obj.message !== '[object Object]') {
      return {
        message: obj.message,
        errorCode: topErrorCode,
        programLog: topProgramLog,
      };
    }

    if (typeof obj.error === 'string') {
      return {
        message: obj.error,
        errorCode: topErrorCode,
        programLog: topProgramLog,
      };
    }

    try {
      return {
        message: JSON.stringify(obj),
        errorCode: topErrorCode,
        programLog: topProgramLog,
      };
    } catch {
      return {
        message: 'Unexpected error response format.',
        errorCode: topErrorCode,
        programLog: topProgramLog,
      };
    }
  }

  return { message: String(payload) };
}

function buildLocalAssistantFallback(
  req: AssistantAskRequest
): AssistantAskResponse {
  const q = req.question.toLowerCase();

  if (q.includes('0x1775') || q.includes('limit') || q.includes('agent')) {
    return {
      answer:
        'SnapPass enforces hard on-chain spending guardrails inside `TempCardAccount` (66 bytes). Whenever an user or autonomous AI agent signs `unlock_plan`, the Anchor program checks `require!(plan.price_usdc <= card.spending_limit, ErrorCode::ExceedsSpendingLimit)`. If an AI agent hallucinates a $3.00 purchase on a $1.50 capped card, Solana aborts with custom error `0x1775` (Error 6005).',
      suggested_action: 'Test Mode B in Step 4 (AI Agent Safe-Spend Panel)',
      referenced_pda: '6QzjKtREDz1rtvQDApAS4m3SvhjmXiiPm6QiSznU6ZAG',
      source: 'local_knowledge',
    };
  }

  if (q.includes('gas') || q.includes('relayer') || q.includes('role')) {
    return {
      answer:
        'Our FastAPI Gasless Relayer pays 100% of Solana network fees (`Slot 0 = payer`) while your browser ephemeral Ed25519 keypair co-signs as `Slot 1 = owner`. The Relayer Firewall enforces strict Role-Pinning: the Relayer public key is forbidden from appearing in `ix.accounts[1..N]`, preventing fee-payer authority spoofing.',
      suggested_action: 'Claim a $5.00 Voucher with 0 SOL in your wallet',
      referenced_pda: '2qoPLfHtnu6wmqhLPLBVCwHkNadWHtHg8wd9mqs96QT9',
      source: 'local_knowledge',
    };
  }

  if (q.includes('refund') || q.includes('close') || q.includes('defi')) {
    return {
      answer:
        'Every `TempCardAccount` is backed 1:1 by Mock-USDC escrowed in the Program Vault PDA (`C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg`). Calling `close_card` atomically zeroes the card balance, marks `is_active = false`, and transfers remaining USDC from the Vault PDA back to the designated refund token account.',
      suggested_action: 'Click "Close & Refund Card" in the Virtual Card widget',
      referenced_pda: 'C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg',
      source: 'local_knowledge',
    };
  }

  return {
    answer:
      'SnapPass eliminates +30% LATAM international card FX taxes and 5-step Web3 onboarding via SHA-256 prepaid vouchers, local ephemeral Ed25519 keypairs, gasless scoped virtual cards (`TempCardAccount`), and 206-byte on-chain licenses (`EntitlementPass`) queryable by any Web2 backend.',
    suggested_action: 'Mint a $5.00 Demo Voucher in Step 1 to begin',
    referenced_pda: '9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv',
    source: 'local_knowledge',
  };
}

async function httpJson<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const parsed = extractApiErrorMessage(body);
    const fallbackMsg =
      parsed.message && parsed.message !== '{}'
        ? parsed.message
        : `HTTP ${res.status} error calling ${normalizedPath}`;
    const err = new Error(fallbackMsg) as Error & {
      status?: number;
      errorCode?: string;
      programLog?: string;
    };
    err.status = res.status;
    err.errorCode = parsed.errorCode;
    err.programLog = parsed.programLog;
    throw err;
  }
  return body as T;
}

export const snapPassApi = {
  /**
   * 1. GET /api/v1/config
   */
  async getConfig(): Promise<ProtocolConfigResponse> {
    if (isMockModeEnabled()) {
      return MOCK_PROTOCOL_CONFIG;
    }
    return httpJson<ProtocolConfigResponse>('/api/v1/config');
  },

  /**
   * 2. POST /api/v1/demo/mint-voucher
   */
  async mintDemoVoucher(
    req?: MintVoucherRequest
  ): Promise<MintVoucherResponse> {
    if (isMockModeEnabled()) {
      return mockMintVoucher(req);
    }
    return httpJson<MintVoucherResponse>('/api/v1/demo/mint-voucher', {
      method: 'POST',
      body: JSON.stringify(req || { amount_usdc: 5_000_000, ttl_secs: 86400 }),
    });
  },

  /**
   * 3A. POST /api/v1/relay -> claim_voucher_to_card
   */
  async claimVoucherToCard(params: {
    config: ProtocolConfigResponse;
    ownerPubkey: PublicKey;
    signTransaction: (tx: Transaction) => Promise<Transaction>;
    secretCode: string;
    spendingLimitUsdc: number;
    cardTtlSecs: number;
  }): Promise<RelayTransactionResponse> {
    if (isMockModeEnabled()) {
      return mockClaimVoucherToCard({
        ownerPubkey: params.ownerPubkey.toBase58(),
        secretCode: params.secretCode,
        spendingLimitUsdc: params.spendingLimitUsdc,
        cardTtlSecs: params.cardTtlSecs,
      });
    }

    const transactionBase64 = await buildClaimVoucherPartialTx(params);
    return httpJson<RelayTransactionResponse>('/api/v1/relay', {
      method: 'POST',
      body: JSON.stringify({ transaction_base64: transactionBase64 }),
    });
  },

  /**
   * 3B. POST /api/v1/relay -> unlock_plan
   */
  async unlockPlan(params: {
    config: ProtocolConfigResponse;
    ownerPubkey: PublicKey;
    signTransaction: (tx: Transaction) => Promise<Transaction>;
    planId: string;
  }): Promise<RelayTransactionResponse> {
    if (isMockModeEnabled()) {
      return mockUnlockPlan({
        ownerPubkey: params.ownerPubkey.toBase58(),
        planId: params.planId,
      });
    }

    const { transactionBase64 } = await buildUnlockPlanPartialTx(params);
    return httpJson<RelayTransactionResponse>('/api/v1/relay', {
      method: 'POST',
      body: JSON.stringify({ transaction_base64: transactionBase64 }),
    });
  },

  /**
   * 3C. POST /api/v1/relay -> close_card
   */
  async closeCard(params: {
    config: ProtocolConfigResponse;
    ownerPubkey: PublicKey;
    signTransaction: (tx: Transaction) => Promise<Transaction>;
    refundTokenAccountOverride?: string;
  }): Promise<RelayTransactionResponse> {
    if (isMockModeEnabled()) {
      return mockCloseCard({
        ownerPubkey: params.ownerPubkey.toBase58(),
      });
    }

    const transactionBase64 = await buildCloseCardPartialTx(params);
    return httpJson<RelayTransactionResponse>('/api/v1/relay', {
      method: 'POST',
      body: JSON.stringify({ transaction_base64: transactionBase64 }),
    });
  },

  /**
   * 4. GET /api/v1/cards/{owner_pubkey}
   */
  async getCard(ownerPubkey: string): Promise<TempCardResponse> {
    if (isMockModeEnabled()) {
      return mockGetCard(ownerPubkey);
    }
    return httpJson<TempCardResponse>(`/api/v1/cards/${ownerPubkey}`);
  },

  /**
   * 5. GET /api/v1/entitlements/{payer_wallet}/{merchant}/{plan_id}
   */
  async getEntitlement(
    payerWallet: string,
    merchant: string,
    planId: string
  ): Promise<EntitlementResponse> {
    if (isMockModeEnabled()) {
      return mockGetEntitlement(payerWallet, merchant, planId);
    }
    return httpJson<EntitlementResponse>(
      `/api/v1/entitlements/${payerWallet}/${merchant}/${planId}`
    );
  },

  /**
   * 6. POST /api/v1/agent/auto-unlock
   */
  async agentAutoUnlock(
    req: AgentAutoUnlockRequest,
    ownerPubkey?: string
  ): Promise<AgentAutoUnlockResponse> {
    if (isMockModeEnabled()) {
      return mockAgentAutoUnlock(req, ownerPubkey);
    }
    return httpJson<AgentAutoUnlockResponse>('/api/v1/agent/auto-unlock', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  },

  /**
   * 7. POST /api/v1/assistant/ask (Live Protocol Assistant with local resilient fallback)
   */
  async askProtocolAssistant(
    req: AssistantAskRequest
  ): Promise<AssistantAskResponse> {
    if (isMockModeEnabled()) {
      return buildLocalAssistantFallback(req);
    }
    try {
      const live = await httpJson<AssistantAskResponse>(
        '/api/v1/assistant/ask',
        {
          method: 'POST',
          body: JSON.stringify(req),
        }
      );
      return { ...live, source: 'live_backend' };
    } catch {
      return buildLocalAssistantFallback(req);
    }
  },
};
