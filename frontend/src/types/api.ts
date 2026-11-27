// ============================================================================
// SnapPass — REST API Contract Types (1:1 with .planning/API_SPEC.md)
// ============================================================================

export interface MerchantPlanItem {
  plan_id: string;
  tier: 'PRO' | 'ENTERPRISE' | string;
  feature_tag: string;
  title: string;
  price_usdc: number; // Base units (6 decimals; $0.75 = 750_000)
  price_display: string;
  duration_secs: number;
  duration_display: string;
  plan_pda: string;
}

export interface ProtocolConfigResponse {
  network: string;
  rpc_url: string;
  program_id: string;
  usdc_mint: string;
  protocol_config_pda: string;
  vault_token_pda: string;
  relayer_pubkey: string;
  merchant_pubkey: string;
  merchant_treasury_token: string;
  demo_refund_token_account: string;
  plans: MerchantPlanItem[];
}

export interface MintVoucherRequest {
  amount_usdc?: number;
  ttl_secs?: number;
}

export interface MintVoucherResponse {
  secret_code: string;
  voucher_hash_hex: string;
  voucher_pda: string;
  amount_usdc: number;
  amount_display: string;
  expires_at: number;
  tx_signature: string;
  explorer_url: string;
}

export type RelayedInstructionType =
  | 'claim_voucher_to_card'
  | 'unlock_plan'
  | 'close_card';

export interface RelayTransactionRequest {
  transaction_base64: string;
}

export interface RelayTransactionResponse {
  status: 'confirmed' | string;
  instruction_type: RelayedInstructionType;
  tx_signature: string;
  explorer_url: string;
}

export interface TempCardResponse {
  exists: boolean;
  pda: string;
  owner: string;
  balance_usdc: number;
  balance_display: string;
  spending_limit_usdc: number;
  spending_limit_display: string;
  expires_at: number;
  is_active: boolean;
  is_expired: boolean;
}

export interface EntitlementResponse {
  active: boolean;
  valid: boolean;
  payer_wallet: string;
  merchant: string;
  plan_id: string;
  tier: string;
  feature_tag: string;
  expires_at: number;
  receipt_hash: string;
  pda: string;
  explorer_url: string;
}

export interface AgentAutoUnlockRequest {
  task_prompt: string;
  target_url?: string;
  agent_card_secret_key_hex?: string;
  simulate_hallucination: boolean;
}

export interface AgentAutoUnlockResponse {
  agent_decision: string;
  selected_plan_id: string;
  price_usdc: number;
  card_spending_limit_usdc: number;
  onchain_status: 'UNLOCKED' | 'BLOCKED_BY_SMART_CONTRACT';
  tx_signature?: string;
  explorer_url?: string;
  entitlement_pda?: string;
  error_code?: string;
  program_log?: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  action: string;
  status: 'confirmed' | 'blocked' | 'info';
  detail: string;
  txSignature?: string;
  explorerUrl?: string;
  errorCode?: string;
}

export interface AssistantAskRequest {
  question: string;
  context?: {
    wallet_mode?: string;
    owner_pubkey?: string;
    card_balance_usdc?: number;
    card_spending_limit_usdc?: number;
    unlocked_plans?: string[];
  };
}

export interface AssistantAskResponse {
  answer: string;
  suggested_action?: string;
  referenced_pda?: string;
  source?: 'live_backend' | 'local_knowledge';
}

