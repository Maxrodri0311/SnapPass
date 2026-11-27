import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { snapPassApi } from '../../services/apiClient';
import { SnapButton } from '../fx/SnapButton';

interface AssistantCommunityDrawerProps {
  walletMode: string;
  ownerPubkey: string;
  cardBalanceUsdc: number;
  cardSpendingLimitUsdc: number;
  unlockedPlans: string[];
  programId: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedAction?: string;
}

const QUICK_CHIPS = [
  'How does it beat +30% FX taxes?',
  'How does 0-SOL gasless work?',
  "Why can't an AI agent drain my card?",
  'How do SaaS apps verify passes?',
];

const HACKATHON_TRACKS = [
  {
    name: 'Best App Overall on Solana ($5,000)',
    proof:
      'End-to-end Prepaid Voucher → Ephemeral Ed25519 Wallet → Gasless FastAPI Relayer → 1-Click SaaS Unlock.',
  },
  {
    name: 'Dev3pack Argentina Local Track ($500)',
    proof:
      'Eliminates +30% international card FX taxes & 5-step P2P crypto onboarding via prepaid USDC commitments.',
  },
  {
    name: 'Best DeFi App on Solana ($250)',
    proof:
      'Non-custodial SPL Vault Escrow PDA + Scoped TempCardAccount (66 B) with instant Close & Refund settlement.',
  },
  {
    name: 'Best Agentic App on Solana ($250)',
    proof:
      'Smart-contract spending_limit guardrail blocks hallucinated AI agent overspends on-chain (Error 0x1775).',
  },
];

export const AssistantCommunityDrawer: React.FC<
  AssistantCommunityDrawerProps
> = ({
  walletMode,
  ownerPubkey,
  cardBalanceUsdc,
  cardSpendingLimitUsdc,
  unlockedPlans,
  programId,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ai' | 'community'>('ai');
  const [inputQuestion, setInputQuestion] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am the SnapPass Protocol Guide. Ask me how our SHA-256 prepaid vouchers, Role-Pinned Gasless Relayer, or AI Agent Safe-Spend guardrails (0x1775) work on Solana Devnet.',
      suggestedAction: 'Click any quick chip above to test',
    },
  ]);

  const handleAsk = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isAsking) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputQuestion('');
    setIsAsking(true);

    try {
      const res = await snapPassApi.askProtocolAssistant({
        question: trimmed,
        context: {
          wallet_mode: walletMode,
          owner_pubkey: ownerPubkey,
          card_balance_usdc: cardBalanceUsdc,
          card_spending_limit_usdc: cardSpendingLimitUsdc,
          unlocked_plans: unlockedPlans,
        },
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          suggestedAction: res.suggested_action,
        },
      ]);
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <>
      {/* Sleek Vertical Edge Tab Anchored to Right Side of Screen */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="fixed right-0 top-1/2 z-40 -translate-y-1/2 rounded-l-2xl border border-r-0 border-[#E5E3DC] bg-white/90 px-2.5 py-4 text-xs font-bold text-[#09090B] shadow-lg backdrop-blur-xl transition hover:border-[#FACC15] hover:pr-3.5 dark:border-white/15 dark:bg-[#12121A]/90 dark:text-zinc-200 dark:hover:border-amber-300/60"
        title="Open SnapPass AI Guide & Community Tracks"
      >
        <div className="flex flex-col items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-[#EAB308] dark:text-amber-300" />
          <span
            style={{ writingMode: 'vertical-rl' }}
            className="rotate-180 font-mono text-[11px] font-bold tracking-wider"
          >
            AI &amp; Community
          </span>
        </div>
      </button>

      {/* Slide-Over Glassmorphism Drawer */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
            />

            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[#E5E3DC] bg-[#FAF9F5]/95 p-5 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0B0B10]/95"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-[#E5E3DC] pb-3.5 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FACC15] text-[#09090B] dark:bg-amber-400/15 dark:text-amber-300">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#09090B] dark:text-zinc-100">
                      SnapPass AI &amp; Community
                    </h3>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                      Context-aware protocol guide &amp; Devnet verification links
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#09090B] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Internal 2-Tab Switcher */}
              <div className="mt-3.5 grid grid-cols-2 gap-2 rounded-xl border border-[#E5E3DC] bg-white/80 p-1 dark:border-white/10 dark:bg-white/[0.03]">
                <button
                  type="button"
                  onClick={() => setActiveTab('ai')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                    activeTab === 'ai'
                      ? 'bg-[#FACC15] text-[#09090B] dark:bg-amber-400/20 dark:text-amber-200'
                      : 'text-slate-600 hover:text-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Guide</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('community')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition ${
                    activeTab === 'community'
                      ? 'bg-[#FACC15] text-[#09090B] dark:bg-amber-400/20 dark:text-amber-200'
                      : 'text-slate-600 hover:text-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Community &amp; Tracks</span>
                </button>
              </div>

              {/* Tab Content */}
              {activeTab === 'ai' ? (
                <div className="mt-4 flex flex-1 flex-col overflow-hidden">
                  {/* Quick Starter Chips */}
                  <div className="flex flex-wrap gap-1.5 pb-3">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleAsk(chip)}
                        className="rounded-full border border-[#E5E3DC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#09090B] transition hover:border-[#FACC15] hover:bg-[#FACC15]/15 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-amber-300/50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  {/* Messages Feed */}
                  <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-3 text-xs leading-relaxed ${
                          m.role === 'user'
                            ? 'ml-6 border-[#EAB308]/40 bg-[#FACC15]/15 font-semibold text-[#09090B] dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-zinc-100'
                            : 'mr-4 border-[#E5E3DC] bg-white/90 text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-200'
                        }`}
                      >
                        <p>{m.text}</p>
                        {m.suggestedAction && (
                          <div className="mt-2 rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-800 dark:text-[#34D399]">
                            Next Step: {m.suggestedAction}
                          </div>
                        )}
                      </div>
                    ))}
                    {isAsking && (
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                        <span>Inspecting on-chain context...</span>
                      </div>
                    )}
                  </div>

                  {/* Input Box */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAsk(inputQuestion);
                    }}
                    className="mt-3 flex items-center gap-2 border-t border-[#E5E3DC] pt-3 dark:border-white/10"
                  >
                    <input
                      type="text"
                      value={inputQuestion}
                      onChange={(e) => setInputQuestion(e.target.value)}
                      placeholder="Ask about PDAs, Role-Pinning, or 0x1775..."
                      className="flex-1 rounded-xl border border-[#E5E3DC] bg-white px-3 py-2 text-xs text-[#09090B] focus:border-[#EAB308] focus:outline-none dark:border-white/15 dark:bg-[#09090D] dark:text-zinc-100 dark:focus:border-amber-300/60"
                    />
                    <SnapButton
                      type="submit"
                      variant="primary"
                      disabled={isAsking || !inputQuestion.trim()}
                      className="px-3 py-2"
                    >
                      <Send className="h-3.5 w-3.5" />
                    </SnapButton>
                  </form>
                </div>
              ) : (
                <div className="mt-4 flex-1 space-y-4 overflow-y-auto pr-1">
                  {/* Direct Repository & Program Links */}
                  <div className="space-y-2">
                    <a
                      href="https://github.com/Maxrodri0311/SnapPass"
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-xl border border-[#E5E3DC] bg-white p-3 text-xs font-bold text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-100 dark:hover:border-white/25"
                    >
                      <span className="flex items-center gap-2">
                        <GitBranch className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                        <span>GitHub Repository (Open-Source Protocol)</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>

                    <a
                      href={`https://explorer.solana.com/address/${programId}?cluster=devnet`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-xl border border-[#E5E3DC] bg-white p-3 text-xs font-bold text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.03] dark:text-zinc-100 dark:hover:border-white/25"
                    >
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
                        <span>Solana Devnet Explorer (Anchor Program)</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </a>
                  </div>

                  {/* 4 Dev3pack Hackathon Track Verification Checklist */}
                  <div className="space-y-2.5">
                    <h4 className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Dev3pack Multi-Track Qualification
                    </h4>
                    {HACKATHON_TRACKS.map((t) => (
                      <div
                        key={t.name}
                        className="rounded-xl border border-[#E5E3DC] bg-white/80 p-3 dark:border-white/10 dark:bg-white/[0.03]"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#09090B] dark:text-zinc-100">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-[#34D399]" />
                          <span>{t.name}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-zinc-400">
                          {t.proof}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};
