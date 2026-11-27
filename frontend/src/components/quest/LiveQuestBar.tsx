import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CreditCard,
  Flame,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
} from 'lucide-react';

export interface QuestProgressState {
  mintedVoucher: boolean;
  activatedCard: boolean;
  unlockedOrTestedFirewall: boolean;
  burnedAndRefunded: boolean;
}

interface LiveQuestBarProps {
  progress: QuestProgressState;
  onSelectQuestFocus?: (stepIndex: number) => void;
}

export const LiveQuestBar: React.FC<LiveQuestBarProps> = ({
  progress,
  onSelectQuestFocus,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);

  const quests = [
    {
      id: 1,
      title: 'Mint Yellow Voucher',
      badge: 'LATAM Track',
      description:
        'Generate $5 in prepaid USDC — skips +30% FX card taxes & 5-step exchange onboarding.',
      done: progress.mintedVoucher,
      icon: Ticket,
    },
    {
      id: 2,
      title: 'Activate Scoped Card',
      badge: 'Gasless UX',
      description:
        'Claim gaslessly with a $1.50/tx cap — neither merchants nor AI can overcharge you.',
      done: progress.activatedCard,
      icon: CreditCard,
    },
    {
      id: 3,
      title: 'Unlock + Test AI Firewall',
      badge: 'Agentic Track',
      description:
        'Spend $0.75 in 1 click, then fire a $3.00 AI overspend to watch Solana block it on-chain.',
      done: progress.unlockedOrTestedFirewall,
      icon: ShieldCheck,
    },
    {
      id: 4,
      title: 'Burn & Refund Card',
      badge: 'DeFi Settlement',
      description:
        'Close the disposable card anytime and refund unspent USDC back to escrow.',
      done: progress.burnedAndRefunded,
      icon: Flame,
    },
  ];

  const completedCount = quests.filter((q) => q.done).length;
  const totalXp = completedCount * 250;
  const progressPct = (completedCount / quests.length) * 100;

  return (
    <div className="snap-glass-panel rounded-2xl px-4 py-3.5 shadow-lg sm:px-5">
      {/* Compact Single-Line Header with Collapse / Expand Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#09090B]/20 bg-[#FACC15] text-[#09090B] dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
            <Trophy className="h-3.5 w-3.5" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#09090B] dark:text-zinc-100">
              Judge Quest: {completedCount}/4 • {totalXp} XP
            </h2>
            {!isCollapsed && (
              <span className="hidden text-[11px] text-slate-500 dark:text-zinc-400 lg:inline">
                — Complete all 4 milestones to verify every track on Devnet
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Progress Meter */}
          <div className="flex w-36 items-center gap-2 sm:w-48">
            <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#E5E3DC] bg-slate-200/80 dark:border-white/10 dark:bg-zinc-800">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ type: 'spring', stiffness: 180, damping: 24 }}
                className="h-full rounded-full bg-gradient-to-r from-[#FACC15] via-[#34D399] to-[#22D3EE]"
              />
            </div>
            <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-zinc-300">
              {Math.round(progressPct)}%
            </span>
          </div>

          {/* Collapse / Expand Button */}
          <button
            type="button"
            onClick={() => setIsCollapsed((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E3DC] bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-300 dark:hover:border-white/25"
          >
            <span>{isCollapsed ? 'Expand' : 'Collapse'}</span>
            {isCollapsed ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable 4-Card Grid */}
      <AnimatePresence initial={false}>
        {!isCollapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {quests.map((q, idx) => {
                const Icon = q.icon;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() =>
                      onSelectQuestFocus && onSelectQuestFocus(idx + 1)
                    }
                    className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                      q.done
                        ? 'border-[#34D399]/50 bg-[#34D399]/10 dark:border-[#34D399]/40 dark:bg-[#34D399]/[0.07]'
                        : 'border-[#E5E3DC] bg-white/75 hover:border-[#FACC15] dark:border-white/[0.08] dark:bg-white/[0.02] dark:hover:border-white/20'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
                            q.done
                              ? 'bg-[#34D399]/20 text-emerald-900 dark:text-[#34D399]'
                              : 'bg-[#FACC15]/20 text-[#09090B] dark:bg-white/[0.06] dark:text-amber-300/90'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>
                            M{q.id} • {q.badge}
                          </span>
                        </span>

                        {q.done ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-700 dark:text-[#34D399]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            +250 XP
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400 dark:text-zinc-500">
                            <Circle className="h-3.5 w-3.5" />
                            250 XP
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 text-xs font-bold text-[#09090B] dark:text-zinc-100">
                        {q.title}
                      </h3>
                      <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-zinc-400">
                        {q.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {completedCount === 4 && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#34D399]/50 bg-[#34D399]/10 px-4 py-2.5 text-xs font-bold text-[#09090B] dark:text-zinc-100">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                  <span>
                    Protocol Master Unlocked (1,000 XP) — All 4 Solana Hackathon
                    Tracks Verified On-Chain!
                  </span>
                </div>
                <span className="font-mono text-[11px] text-emerald-800 dark:text-[#34D399]">
                  VERIFIED ON SOLANA DEVNET
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
