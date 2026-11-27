// ============================================================================
// SnapPass — Anchor Instruction Builder & Partial-Signer (@solana/web3.js)
// Enforces Patch #2 (Relayer Role-Pinning: Slot 0 = payer, Slot 1 = owner)
// and Patch #3 (Ephemeral Wallet Refund Compatibility via demo_refund_token_account)
// ============================================================================

import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import { Buffer } from 'buffer';
import { ProtocolConfigResponse } from '../types/api';

export const TOKEN_PROGRAM_ID = new PublicKey(
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
);

export async function sha256Bytes(input: string | Uint8Array): Promise<Uint8Array> {
  const data =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const hashBuffer = await crypto.subtle.digest('SHA-256', data as BufferSource);
  return new Uint8Array(hashBuffer);
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes = await sha256Bytes(input);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getAnchorDiscriminator(ixName: string): Promise<Buffer> {
  const digest = await sha256Bytes(`global:${ixName}`);
  return Buffer.from(digest.slice(0, 8));
}

function encodeBorshString(str: string): Buffer {
  const utf8 = Buffer.from(str, 'utf8');
  const len = Buffer.alloc(4);
  len.writeUInt32LE(utf8.length, 0);
  return Buffer.concat([len, utf8]);
}

function encodeU64LE(value: number | bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(Math.round(Number(value))), 0);
  return buf;
}

function encodeI64LE(value: number | bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64LE(BigInt(Math.round(Number(value))), 0);
  return buf;
}

/**
 * Deterministic PDA derivations matching programs/snappass/src/lib.rs
 */
export function deriveVoucherPda(
  voucherHashBytes: Uint8Array,
  programId: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('voucher'), Buffer.from(voucherHashBytes)],
    programId
  );
  return pda;
}

export function deriveTempCardPda(
  owner: PublicKey,
  programId: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('card'), owner.toBuffer()],
    programId
  );
  return pda;
}

export function deriveMerchantPlanPda(
  merchant: PublicKey,
  planId: string,
  programId: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from('plan'), merchant.toBuffer(), Buffer.from(planId, 'utf8')],
    programId
  );
  return pda;
}

export function deriveEntitlementPda(
  payerWallet: PublicKey,
  merchant: PublicKey,
  planId: string,
  programId: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from('entitlement'),
      payerWallet.toBuffer(),
      merchant.toBuffer(),
      Buffer.from(planId, 'utf8'),
    ],
    programId
  );
  return pda;
}

/**
 * Builds and partial-signs `claim_voucher_to_card(voucher_hash, secret_code, spending_limit, card_ttl_secs)`
 * Role-Pinning:
 *   ix.accounts[0] = relayer_pubkey (payer, Signer, Writable)
 *   ix.accounts[1] = owner_pubkey (owner, Signer, Writable)
 */
export async function buildClaimVoucherPartialTx(params: {
  config: ProtocolConfigResponse;
  ownerPubkey: PublicKey;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  secretCode: string;
  spendingLimitUsdc: number;
  cardTtlSecs: number;
}): Promise<string> {
  const {
    config,
    ownerPubkey,
    signTransaction,
    secretCode,
    spendingLimitUsdc,
    cardTtlSecs,
  } = params;

  const programId = new PublicKey(config.program_id);
  const relayerPubkey = new PublicKey(config.relayer_pubkey);
  const voucherHashBytes = await sha256Bytes(secretCode.trim());
  const voucherPda = deriveVoucherPda(voucherHashBytes, programId);
  const cardPda = deriveTempCardPda(ownerPubkey, programId);

  const discriminator = await getAnchorDiscriminator('claim_voucher_to_card');
  const data = Buffer.concat([
    discriminator,
    Buffer.from(voucherHashBytes), // [u8; 32]
    encodeBorshString(secretCode.trim()), // String
    encodeU64LE(spendingLimitUsdc), // u64
    encodeI64LE(cardTtlSecs), // i64
  ]);

  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: relayerPubkey, isSigner: true, isWritable: true }, // Slot 0: payer (mut, Signer)
      { pubkey: ownerPubkey, isSigner: true, isWritable: false }, // Slot 1: owner (Signer)
      { pubkey: voucherPda, isSigner: false, isWritable: true }, // voucher (mut)
      { pubkey: cardPda, isSigner: false, isWritable: true }, // card (init_if_needed, mut)
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });

  return partialSignAndSerialize({
    rpcUrl: config.rpc_url,
    relayerPubkey,
    instruction,
    signTransaction,
  });
}

/**
 * Builds and partial-signs `unlock_plan(plan_id, receipt_hash)`
 * Role-Pinning:
 *   ix.accounts[0] = relayer_pubkey (payer, Signer, Writable)
 *   ix.accounts[1] = owner_pubkey (owner, Signer, Writable)
 */
export async function buildUnlockPlanPartialTx(params: {
  config: ProtocolConfigResponse;
  ownerPubkey: PublicKey;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  planId: string;
}): Promise<{ transactionBase64: string; receiptHashHex: string }> {
  const { config, ownerPubkey, signTransaction, planId } = params;

  const programId = new PublicKey(config.program_id);
  const relayerPubkey = new PublicKey(config.relayer_pubkey);
  const merchantPubkey = new PublicKey(config.merchant_pubkey);
  const configPda = new PublicKey(config.protocol_config_pda);
  const usdcMint = new PublicKey(config.usdc_mint);
  const vaultTokenPda = new PublicKey(config.vault_token_pda);
  const merchantTreasuryToken = new PublicKey(config.merchant_treasury_token);

  const cardPda = deriveTempCardPda(ownerPubkey, programId);
  const planItem = config.plans.find((p) => p.plan_id === planId);
  const planPda = planItem
    ? new PublicKey(planItem.plan_pda)
    : deriveMerchantPlanPda(merchantPubkey, planId, programId);
  const entitlementPda = deriveEntitlementPda(
    ownerPubkey,
    merchantPubkey,
    planId,
    programId
  );

  const receiptPreimage = `${ownerPubkey.toBase58()}:${planId}:${Date.now()}`;
  const receiptHashBytes = await sha256Bytes(receiptPreimage);
  const receiptHashHex = Array.from(receiptHashBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const discriminator = await getAnchorDiscriminator('unlock_plan');
  const data = Buffer.concat([
    discriminator,
    encodeBorshString(planId), // String
    Buffer.from(receiptHashBytes), // [u8; 32]
  ]);

  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: relayerPubkey, isSigner: true, isWritable: true }, // 0: payer
      { pubkey: ownerPubkey, isSigner: true, isWritable: false }, // 1: owner
      { pubkey: configPda, isSigner: false, isWritable: false }, // 2: config
      { pubkey: usdcMint, isSigner: false, isWritable: false }, // 3: usdc_mint
      { pubkey: cardPda, isSigner: false, isWritable: true }, // 4: card (mut)
      { pubkey: merchantPubkey, isSigner: false, isWritable: false }, // 5: merchant
      { pubkey: planPda, isSigner: false, isWritable: false }, // 6: plan
      { pubkey: vaultTokenPda, isSigner: false, isWritable: true }, // 7: vault_token_account (mut)
      { pubkey: merchantTreasuryToken, isSigner: false, isWritable: true }, // 8: merchant_treasury_token (mut)
      { pubkey: entitlementPda, isSigner: false, isWritable: true }, // 9: entitlement (mut)
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // 10: token_program
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }, // 11: system_program
    ],
    data,
  });

  const transactionBase64 = await partialSignAndSerialize({
    rpcUrl: config.rpc_url,
    relayerPubkey,
    instruction,
    signTransaction,
  });

  return { transactionBase64, receiptHashHex };
}

/**
 * Builds and partial-signs `close_card()`
 * Uses Patch #3 (`demo_refund_token_account`) so ephemeral wallets without an ATA
 * refund unspent demo USDC cleanly to the demo liquidity pool.
 */
export async function buildCloseCardPartialTx(params: {
  config: ProtocolConfigResponse;
  ownerPubkey: PublicKey;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
  refundTokenAccountOverride?: string;
}): Promise<string> {
  const {
    config,
    ownerPubkey,
    signTransaction,
    refundTokenAccountOverride,
  } = params;

  const programId = new PublicKey(config.program_id);
  const relayerPubkey = new PublicKey(config.relayer_pubkey);
  const configPda = new PublicKey(config.protocol_config_pda);
  const vaultTokenPda = new PublicKey(config.vault_token_pda);
  const cardPda = deriveTempCardPda(ownerPubkey, programId);
  const refundTokenAccount = new PublicKey(
    refundTokenAccountOverride || config.demo_refund_token_account
  );

  const discriminator = await getAnchorDiscriminator('close_card');

  const instruction = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: relayerPubkey, isSigner: true, isWritable: true }, // 0: payer
      { pubkey: ownerPubkey, isSigner: true, isWritable: false }, // 1: owner
      { pubkey: configPda, isSigner: false, isWritable: false }, // 2: config
      { pubkey: cardPda, isSigner: false, isWritable: true }, // 3: card (mut)
      { pubkey: vaultTokenPda, isSigner: false, isWritable: true }, // 4: vault_token_account (mut)
      { pubkey: refundTokenAccount, isSigner: false, isWritable: true }, // 5: refund_token_account (mut)
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // 6: token_program
    ],
    data: discriminator,
  });

  return partialSignAndSerialize({
    rpcUrl: config.rpc_url,
    relayerPubkey,
    instruction,
    signTransaction,
  });
}

async function partialSignAndSerialize(params: {
  rpcUrl: string;
  relayerPubkey: PublicKey;
  instruction: TransactionInstruction;
  signTransaction: (tx: Transaction) => Promise<Transaction>;
}): Promise<string> {
  const { rpcUrl, relayerPubkey, instruction, signTransaction } = params;
  const connection = new Connection(rpcUrl, 'confirmed');
  const { blockhash } = await connection.getLatestBlockhash('confirmed');

  const tx = new Transaction({
    recentBlockhash: blockhash,
    feePayer: relayerPubkey, // Slot 0 pinned to Relayer
  }).add(instruction);

  const partiallySigned = await signTransaction(tx);
  const rawBytes = partiallySigned.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  return Buffer.from(rawBytes).toString('base64');
}
