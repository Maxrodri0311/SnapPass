import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Shield,
  Sliders,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { MintVoucherResponse } from '../../types/api';
import { shortenAddress } from '../../services/ephemeralWallet';
import { SnapButton } from '../fx/SnapButton';

interface VoucherRedeemPanelProps {
  lastMintedVoucher: MintVoucherResponse | null;
  isMinting: boolean;
  isClaiming: boolean;
  onMintDemoVoucher: () => Promise<MintVoucherResponse | null>;
  onClaimVoucherToCard: (params: {
    secretCode: string;
    spendingLimitUsdc: number;
    cardTtlSecs: number;
  }) => Promise<void>;
}

const SPENDING_LIMIT_OPTIONS = [
  { label: '$1.00 / tx (Strict Micro-Cap)', value: 1_000_000 },
  { label: '$1.50 / tx (Recommended AI Guardrail)', value: 1_500_000 },
  { label: '$2.00 / tx (Standard Cap)', value: 2_000_000 },
  { label: '$5.00 / tx (Full Voucher Balance)', value: 5_000_000 },
];

const TTL_OPTIONS = [
  { label: '1 Hour Auto-Expiry', value: 3600 },
  { label: '24 Hours Auto-Expiry', value: 86400 },
  { label: '7 Days Auto-Expiry', value: 604800 },
];

export const VoucherRedeemPanel: React.FC<VoucherRedeemPanelProps> = ({
  lastMintedVoucher,
  isMinting,
  isClaiming,
  onMintDemoVoucher,
  onClaimVoucherToCard,
}) => {
  const [secretCode, setSecretCode] = useState<string>('');
  const [spendingLimitUsdc, setSpendingLimitUsdc] = useState<number>(1_500_000);
  const [cardTtlSecs, setCardTtlSecs] = useState<number>(3600);

  const handleMintClick = async () => {
    const res = await onMintDemoVoucher();
    if (res?.secret_code) {
      setSecretCode(res.secret_code);
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretCode.trim()) return;
    await onClaimVoucherToCard({
      secretCode: secretCode.trim(),
      spendingLimitUsdc,
      cardTtlSecs,
    });
  };

  return (
    <div
      id="snap-voucher-panel"
      className="snap-glass-panel flex h-full flex-col justify-between rounded-2xl p-5 shadow-xl"
    >
      <div>
        {/* Panel Header */}
        <div className="flex items-center justify-between border-b border-[#E5E3DC] pb-3.5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#09090B]/20 bg-[#FACC15] text-[#09090B] shadow-sm dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
              <Ticket className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-zinc-400">
                Prepaid On-Chain Commitment
              </span>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-zinc-100 sm:text-base">
                Mint & Claim Prepaid Yellow Voucher
              </h2>
            </div>
          </div>
          <span className="rounded-lg border border-[#E5E3DC] bg-white/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
            SHA-256 Escrow (90 B)
          </span>
        </div>

        {/* 1-Click Judge Faucet Box */}
        <div className="mt-4 rounded-xl border border-[#E5E3DC] bg-white/80 p-3.5 dark:border-white/10 dark:bg-[#12121A]/85">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#09090B] dark:text-white">
                Instant Judge Voucher Generator
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Locks <strong className="text-emerald-700 dark:text-[#34D399]">$5.00 USDC</strong> in the Solana Vault PDA and issues an off-chain secret code.
              </p>
            </div>
            <SnapButton
              type="button"
              variant="primary"
              onClick={handleMintClick}
              disabled={isMinting}
              className="shrink-0"
            >
              {isMinting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {isMinting ? 'Minting PDA...' : '1-Click Mint $5 Yellow Voucher'}
              </span>
            </SnapButton>
          </div>

          {lastMintedVoucher && (
            <div className="mt-3 rounded-lg border border-[#34D399]/45 bg-[#34D399]/10 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Voucher Funded ({lastMintedVoucher.amount_display})
                </span>
                <a
                  href={lastMintedVoucher.explorer_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-cyan-700 hover:underline dark:text-[#22D3EE]"
                >
                  <span>Tx: {shortenAddress(lastMintedVoucher.tx_signature, 4)}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-600 dark:text-slate-400">
                <span>PDA: {shortenAddress(lastMintedVoucher.voucher_pda, 6)}</span>
                <span>
                  SHA-256: {lastMintedVoucher.voucher_hash_hex.slice(0, 10)}...
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Redemption Form */}
        <form onSubmit={handleClaimSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#09090B] dark:text-slate-200">
              Secret Voucher Code
            </label>
            <input
              type="text"
              value={secretCode}
              onChange={(e) => setSecretCode(e.target.value)}
              placeholder="Click '1-Click Mint' above or paste SNAP-2026-XXXX-XXXX"
              className="mt-1.5 w-full rounded-xl border border-[#E5E3DC] bg-white px-3.5 py-2.5 font-mono text-xs font-semibold text-[#09090B] placeholder-slate-400 focus:border-[#EAB308] focus:outline-none dark:border-white/15 dark:bg-[#09090D] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#FACC15]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-[#09090B] dark:text-slate-200">
                <Sliders className="h-3.5 w-3.5 text-amber-600 dark:text-[#FACC15]" />
                Max Per-Transaction Cap
              </label>
              <select
                value={spendingLimitUsdc}
                onChange={(e) => setSpendingLimitUsdc(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#E5E3DC] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] focus:border-[#EAB308] focus:outline-none dark:border-white/15 dark:bg-[#09090D] dark:text-white dark:focus:border-[#FACC15]"
              >
                {SPENDING_LIMIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#09090B] dark:text-slate-200">
                Card Auto-Expiry (TTL)
              </label>
              <select
                value={cardTtlSecs}
                onChange={(e) => setCardTtlSecs(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#E5E3DC] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] focus:border-[#EAB308] focus:outline-none dark:border-white/15 dark:bg-[#09090D] dark:text-white dark:focus:border-[#FACC15]"
              >
                {TTL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
            <Shield className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-[#FACC15]" />
            <span>
              Enforced on-chain: any charge above your per-tx cap is rejected by Solana (<code className="font-mono">0x1775</code>).
            </span>
          </p>

          <SnapButton
            type="submit"
            variant="primary"
            disabled={isClaiming || !secretCode.trim()}
            className="w-full py-2.5 text-xs sm:text-sm"
          >
            {isClaiming ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Partial-Signing & Relaying Gaslessly...</span>
              </>
            ) : (
              <span>Claim to Virtual Card (0 SOL Gas)</span>
            )}
          </SnapButton>
        </form>
      </div>
    </div>
  );
};
