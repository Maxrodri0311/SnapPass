import React from 'react';
import { ArrowRight, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { shortenAddress } from '../../services/ephemeralWallet';
import { SnapPassLogo } from '../brand/SnapPassLogo';
import { useTheme } from '../../context/ThemeContext';

interface HeaderBarProps {
  activeTab: 'demo' | 'audit';
  txCount: number;
  activePubkey: string;
  mockMode: boolean;
  onSelectTab: (tab: 'demo' | 'audit') => void;
  onJumpToAiGuardrails: () => void;
  onStartDemo: () => void;
  onOpenWalletDrawer: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  txCount,
  activePubkey,
  mockMode,
  onSelectTab,
  onJumpToAiGuardrails,
  onStartDemo,
  onOpenWalletDrawer,
}) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#E5E3DC] bg-[#FAF9F5]/85 backdrop-blur-xl transition-colors dark:border-white/[0.08] dark:bg-[#09090D]/80">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        {/* Left: Clean Logo + Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('demo')}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
        >
          <SnapPassLogo size={34} />
          <span className="text-lg font-extrabold tracking-tight text-[#09090B] dark:text-zinc-100">
            Snap<span className="text-[#EAB308] dark:text-amber-300">Pass</span>
          </span>
        </button>

        {/* Center (Desktop): 3 Clean Navigation Links */}
        <nav className="hidden items-center gap-7 md:flex">
          <button
            type="button"
            onClick={() => onSelectTab('demo')}
            className={`text-xs font-semibold transition ${
              activeTab === 'demo'
                ? 'text-[#09090B] underline decoration-[#FACC15] decoration-2 underline-offset-8 dark:text-zinc-100 dark:decoration-amber-300/80'
                : 'text-slate-600 hover:text-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Live Demo
          </button>

          <button
            type="button"
            onClick={onJumpToAiGuardrails}
            className="text-xs font-semibold text-slate-600 transition hover:text-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            AI Guardrails
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('audit')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition ${
              activeTab === 'audit'
                ? 'text-[#09090B] underline decoration-[#FACC15] decoration-2 underline-offset-8 dark:text-zinc-100 dark:decoration-amber-300/80'
                : 'text-slate-600 hover:text-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <span>Under the Hood</span>
            <span className="rounded-full border border-[#E5E3DC] bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#09090B] dark:border-white/10 dark:bg-white/[0.06] dark:text-zinc-300">
              {txCount}
            </span>
          </button>
        </nav>

        {/* Right: (a) Theme Toggle, (b) Unified Status & Wallet Drawer Pill, (c) Compact Start Demo CTA */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E3DC] bg-white/80 text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:border-white/25"
            title={
              isDark
                ? 'Switch to Warm Ivory Light Mode'
                : 'Switch to Obsidian Dark Mode'
            }
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-[#09090B]" />
            )}
          </button>

          {/* Single Compact Wallet & Environment Status Pill -> Opens Control Drawer */}
          <button
            type="button"
            onClick={onOpenWalletDrawer}
            className="flex items-center gap-2 rounded-full border border-[#E5E3DC] bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-200 dark:hover:border-white/25"
            title="Open Wallet, Relayer Mode & Devnet Control Drawer"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                mockMode
                  ? 'bg-amber-400'
                  : 'bg-[#34D399] shadow-[0_0_8px_#34D399]'
              }`}
            />
            <span>{mockMode ? 'Sandbox' : 'Live'}</span>
            <span className="text-slate-400 dark:text-zinc-600">•</span>
            <code className="font-mono text-[11px] font-bold">
              {shortenAddress(activePubkey, 4)}
            </code>
            <SlidersHorizontal className="h-3 w-3 text-slate-500 dark:text-zinc-400" />
          </button>

          {/* Compact Start Demo Pill */}
          <button
            type="button"
            onClick={onStartDemo}
            className="hidden items-center gap-1.5 rounded-full border border-[#09090B] bg-[#FACC15] px-3.5 py-1.5 text-xs font-bold text-[#09090B] shadow-[2px_2px_0px_#09090B] transition hover:brightness-105 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-200 dark:shadow-none dark:hover:bg-amber-400/25 sm:inline-flex"
          >
            <span>Start Demo</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
