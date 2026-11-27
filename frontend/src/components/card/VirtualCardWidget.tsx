import React from 'react';
import {
  Clock,
  CreditCard,
  ExternalLink,
  Flame,
  Loader2,
  Lock,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { TempCardResponse } from '../../types/api';
import { shortenAddress } from '../../services/ephemeralWallet';
import { useCountdown } from '../../hooks/useCountdown';
import { HolographicTiltCard } from '../fx/HolographicTiltCard';
import { SnapButton } from '../fx/SnapButton';
import { SnapPassLogo } from '../brand/SnapPassLogo';

interface VirtualCardWidgetProps {
  card: TempCardResponse | null;
  isClosing: boolean;
  onCloseAndRefundCard: () => Promise<void>;
}

export const VirtualCardWidget: React.FC<VirtualCardWidgetProps> = ({
  card,
  isClosing,
  onCloseAndRefundCard,
}) => {
  const isActive = Boolean(card?.exists && card?.is_active && !card?.is_expired);
  const countdown = useCountdown(isActive && card ? card.expires_at : 0);

  const balanceUsdc = card?.balance_usdc ?? 0;
  const fundedReferenceUsdc = Math.max(5_000_000, balanceUsdc);
  const fundedReferenceDisplay = `$${(fundedReferenceUsdc / 1_000_000).toFixed(
    2
  )}`;
  const capacityPct = isActive
    ? Math.min(100, Math.round((balanceUsdc / fundedReferenceUsdc) * 100))
    : 0;

  return (
    <div className="snap-glass-panel flex h-full flex-col justify-between rounded-2xl p-5 shadow-xl">
      <div>
        {/* Panel Header */}
        <div className="flex items-center justify-between border-b border-[#E5E3DC] pb-3.5 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#09090B]/20 bg-[#FACC15] text-[#09090B] shadow-sm dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
              <CreditCard className="h-4 w-4" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-zinc-400">
                Best DeFi App Track • Non-Custodial Escrow
              </span>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-zinc-100 sm:text-base">
                Scoped Disposable Virtual Card PDA
              </h2>
            </div>
          </div>
          <span className="rounded-lg border border-[#E5E3DC] bg-white/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
            TempCardAccount (66 B)
          </span>
        </div>

        {/* 3D Interactive Holographic Tilted Fintech Card */}
        <HolographicTiltCard className="mt-4">
          <div
            className={`relative overflow-hidden rounded-2xl border p-5 transition-all ${
              isActive
                ? 'border-[#FACC15]/70 bg-gradient-to-br from-[#09090D] via-[#13131F] to-[#1C180B] text-white shadow-[0_14px_34px_rgba(250,204,21,0.16)]'
                : 'border-slate-800 bg-gradient-to-br from-[#0D0E14] to-[#151722] text-slate-300 opacity-90'
            }`}
          >
            {/* Subtle Holographic Grid Watermark */}
            <div
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{
                backgroundImage:
                  'radial-gradient(#FACC15 0.75px, transparent 0.75px)',
                backgroundSize: '16px 16px',
              }}
            />

            {/* Top Row: Brand Mark, Metallic EMV Chip & Status Pill */}
            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <SnapPassLogo size={28} />
                <div>
                  <span className="block font-mono text-xs font-extrabold tracking-widest text-[#FACC15]">
                    SNAPPASS DEBIT
                  </span>
                  <span className="block font-mono text-[10px] text-slate-400">
                    SOLANA SPL VAULT ESCROW
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 rotate-90 text-[#FACC15]/70" />
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    isActive
                      ? 'border border-[#34D399]/50 bg-[#34D399]/20 text-[#34D399]'
                      : 'border border-slate-700 bg-slate-800/90 text-slate-400'
                  }`}
                >
                  {isActive
                    ? 'ACTIVE ESCROW'
                    : card?.exists
                    ? 'CLOSED & REFUNDED'
                    : 'AWAITING CLAIM'}
                </span>
              </div>
            </div>

            {/* Metallic SVG EMV Smart Chip + Balances */}
            <div className="relative mt-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* Metallic EMV Chip SVG */}
                <svg
                  width="40"
                  height="30"
                  viewBox="0 0 40 30"
                  fill="none"
                  className="shrink-0 rounded-md shadow-inner"
                >
                  <rect
                    width="40"
                    height="30"
                    rx="5"
                    fill="url(#chipGrad)"
                    stroke="#FACC15"
                    strokeOpacity="0.6"
                  />
                  <path
                    d="M0 10H14M26 10H40M0 20H14M26 20H40M14 0V30M26 0V30"
                    stroke="#09090B"
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                  />
                  <defs>
                    <linearGradient
                      id="chipGrad"
                      x1="0"
                      y1="0"
                      x2="40"
                      y2="30"
                      gradientUnits="userSpaceOnUse"
                    >
                      <stop stopColor="#FACC15" />
                      <stop offset="0.5" stopColor="#FDE047" />
                      <stop offset="1" stopColor="#CA8A04" />
                    </linearGradient>
                  </defs>
                </svg>

                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Available Escrow Balance
                  </p>
                  <p className="font-mono text-2xl font-extrabold tabular-nums text-white sm:text-3xl">
                    {card?.balance_display || '$0.00'}{' '}
                    <span className="text-xs font-bold text-[#FACC15]">
                      USDC
                    </span>
                  </p>
                </div>
              </div>

              <div className="border-l border-white/15 pl-4 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Max Per-Tx Cap
                </p>
                <p className="mt-0.5 font-mono text-lg font-extrabold tabular-nums text-[#FACC15] sm:text-xl">
                  {card?.spending_limit_display || '$0.00'}
                </p>
                <span className="font-mono text-[10px] text-[#22D3EE]">
                  Guardrail 0x1775
                </span>
              </div>
            </div>

            {/* Balance Capacity Bar */}
            <div className="relative mt-4">
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>Vault Backing Ratio: 1:1 USDC</span>
                <span>
                  {isActive
                    ? `${capacityPct}% of ${fundedReferenceDisplay}`
                    : '0%'}
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#FACC15] via-[#34D399] to-[#22D3EE] transition-all duration-500"
                  style={{ width: `${isActive ? capacityPct : 0}%` }}
                />
              </div>
            </div>

            {/* Footer: Deterministic Card PDA + Live Countdown */}
            <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 font-mono text-[11px] text-slate-300">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                <span className="text-slate-400">PDA:</span>
                {card?.pda ? (
                  <a
                    href={`https://explorer.solana.com/address/${card.pda}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline"
                  >
                    <span>{shortenAddress(card.pda, 6)}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span>Not derived yet</span>
                )}
              </div>

              <div className="flex items-center gap-1 font-semibold text-[#FACC15]">
                <Clock className="h-3.5 w-3.5" />
                <span>TTL: {isActive ? countdown.formatted : '00:00:00'}</span>
              </div>
            </div>
          </div>
        </HolographicTiltCard>
      </div>

      {/* Bottom Row: Instant DeFi Burn & Refund Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E3DC] bg-white/80 p-3.5 dark:border-white/10 dark:bg-[#12121A]/85">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <strong className="text-[#09090B] dark:text-white">
            Done testing modules?
          </strong>{' '}
          Burn the temporary card and refund remaining USDC in 1 gasless click.
        </div>
        <SnapButton
          type="button"
          variant="danger"
          onClick={onCloseAndRefundCard}
          disabled={!isActive || isClosing}
          className="shrink-0"
        >
          {isClosing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : isActive ? (
            <Flame className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5" />
          )}
          <span>{isClosing ? 'Refunding...' : 'Close & Refund Card'}</span>
        </SnapButton>
      </div>
    </div>
  );
};
