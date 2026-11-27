import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Lock,
  SearchCode,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  EntitlementResponse,
  MerchantPlanItem,
  TempCardResponse,
} from '../../types/api';
import { shortenAddress } from '../../services/ephemeralWallet';
import { SnapButton } from '../fx/SnapButton';

interface MerchantCatalogProps {
  plans: MerchantPlanItem[];
  card: TempCardResponse | null;
  entitlements: Record<string, EntitlementResponse>;
  unlockingPlanId: string | null;
  selectedInspectPlanId: string;
  onUnlockPlan: (planId: string) => Promise<void>;
  onInspectPlanInAuditTab: (planId: string) => void;
}

export const MerchantCatalog: React.FC<MerchantCatalogProps> = ({
  plans,
  card,
  entitlements,
  unlockingPlanId,
  selectedInspectPlanId,
  onUnlockPlan,
  onInspectPlanInAuditTab,
}) => {
  const isCardActive = Boolean(
    card?.exists && card?.is_active && !card?.is_expired
  );
  const cardLimit = card?.spending_limit_usdc ?? 0;

  return (
    <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DC] pb-3.5 dark:border-white/[0.08]">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-zinc-400">
            Micro-Subscriptions & Feature Flags
          </span>
          <h2 className="text-base font-bold text-[#09090B] dark:text-zinc-100">
            1-Click Gasless SaaS Module Catalog (MerchantPlan PDAs)
          </h2>
        </div>
        <span className="rounded-lg border border-[#E5E3DC] bg-white/80 px-2.5 py-1 font-mono text-[10px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300">
          Role-Pinned Relayer: Slot 0 = FeePayer • Slot 1 = Card Owner
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        {plans.map((plan) => {
          const ent = entitlements[plan.plan_id];
          const isUnlocked = Boolean(ent?.valid);
          const exceedsCardLimit =
            isCardActive && plan.price_usdc > cardLimit;
          const isUnlocking = unlockingPlanId === plan.plan_id;
          const isInspected = selectedInspectPlanId === plan.plan_id;

          return (
            <div
              key={plan.plan_id}
              className={`flex h-full flex-col justify-between rounded-2xl border p-4 transition-all ${
                isUnlocked
                  ? 'border-[#34D399]/60 bg-[#34D399]/10 shadow-md dark:border-[#34D399]/50 dark:bg-[#34D399]/10'
                  : exceedsCardLimit
                  ? 'border-amber-500/45 bg-amber-500/5 dark:border-amber-500/35 dark:bg-[#12121A]/85'
                  : 'border-[#E5E3DC] bg-white/80 hover:border-[#FACC15] dark:border-white/10 dark:bg-[#12121A]/85 dark:hover:border-[#FACC15]/50'
              }`}
            >
              <div>
                {/* Top Tier & Status Pills */}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                      plan.tier === 'ENTERPRISE'
                        ? 'border border-amber-500/40 bg-[#FACC15]/20 text-[#09090B] dark:text-[#FACC15]'
                        : 'border border-cyan-500/35 bg-[#22D3EE]/15 text-cyan-800 dark:text-[#22D3EE]'
                    }`}
                  >
                    {plan.tier} • {plan.duration_display}
                  </span>

                  {isUnlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#34D399]/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-900 dark:text-[#34D399]">
                      <CheckCircle2 className="h-3 w-3" />
                      UNLOCKED
                    </span>
                  ) : exceedsCardLimit ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:text-amber-300">
                      <ShieldAlert className="h-3 w-3" />
                      0x1775 Test
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="h-3 w-3" />
                      Locked
                    </span>
                  )}
                </div>

                {/* Title & Slug */}
                <h3 className="mt-3 text-sm font-bold text-[#09090B] dark:text-white">
                  {plan.title}
                </h3>
                <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{plan.feature_tag}</span>
                  <span>{plan.plan_id}</span>
                </div>

                {/* Price */}
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-mono text-2xl font-extrabold tabular-nums text-[#09090B] dark:text-white">
                    {plan.price_display}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    USDC • 0 SOL gas
                  </span>
                </div>

                {/* Guardrail Explanation Badge when price > card.spending_limit */}
                {exceedsCardLimit && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-[#FACC15]" />
                    <span>
                      <strong>Guardrail Test:</strong> Exceeds your{' '}
                      {card?.spending_limit_display} per-tx cap. Clicking below
                      proves Solana blocks overspending (<code className="font-mono font-bold">0x1775</code>).
                    </span>
                  </div>
                )}

                {/* Active Entitlement Receipt */}
                {isUnlocked && ent && (
                  <div className="mt-3 rounded-xl border border-[#34D399]/40 bg-white/90 p-2.5 font-mono text-[11px] dark:bg-[#09090D]/90">
                    <div className="flex items-center justify-between font-bold text-emerald-800 dark:text-[#34D399]">
                      <span>EntitlementPass PDA</span>
                      <a
                        href={ent.explorer_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-700 hover:underline dark:text-[#22D3EE]"
                      >
                        <span>{shortenAddress(ent.pda, 4)}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                    <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                      Receipt: {ent.receipt_hash.slice(0, 22)}...
                    </p>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 space-y-2 pt-2">
                <SnapButton
                  type="button"
                  variant={exceedsCardLimit ? 'glass' : 'primary'}
                  onClick={() => onUnlockPlan(plan.plan_id)}
                  disabled={!isCardActive || isUnlocking}
                  className="w-full py-2 text-xs"
                >
                  {isUnlocking ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Relaying to Devnet...</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3.5 w-3.5" />
                      <span>
                        {isUnlocked
                          ? `Extend +${plan.duration_display} (${plan.price_display})`
                          : exceedsCardLimit
                          ? `Test Guardrail Block (${plan.price_display})`
                          : `1-Click Gasless Unlock (${plan.price_display})`}
                      </span>
                    </>
                  )}
                </SnapButton>

                <button
                  type="button"
                  onClick={() => onInspectPlanInAuditTab(plan.plan_id)}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition ${
                    isInspected
                      ? 'border-[#EAB308] bg-[#FACC15]/15 text-[#09090B] dark:border-[#FACC15]/60 dark:text-[#FACC15]'
                      : 'border-[#E5E3DC] bg-white/60 text-slate-600 hover:border-[#FACC15] hover:text-[#09090B] dark:border-white/10 dark:bg-[#09090D]/60 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <SearchCode className="h-3.5 w-3.5" />
                  <span>Inspect 206-Byte PDA Under the Hood →</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
