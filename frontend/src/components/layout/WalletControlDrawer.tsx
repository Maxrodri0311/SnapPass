import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { ProtocolConfigResponse } from '../../types/api';
import { SnapButton } from '../fx/SnapButton';

interface WalletControlDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  walletMode: 'ephemeral' | 'phantom';
  activePubkey: string;
  mockMode: boolean;
  onToggleMockMode: (enabled: boolean) => void;
  onConnectPhantom: () => void;
  onSwitchToEphemeral: () => void;
  onRotateEphemeral: () => void;
  config: ProtocolConfigResponse;
}

export const WalletControlDrawer: React.FC<WalletControlDrawerProps> = ({
  isOpen,
  onClose,
  walletMode,
  activePubkey,
  mockMode,
  onToggleMockMode,
  onConnectPhantom,
  onSwitchToEphemeral,
  onRotateEphemeral,
  config,
}) => {
  const [copiedKey, setCopiedKey] = useState(false);

  const handleCopyPubkey = () => {
    navigator.clipboard.writeText(activePubkey).catch(() => {});
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 1800);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col justify-between border-l border-[#E5E3DC] bg-[#FAF9F5]/95 p-5 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0B0B10]/95"
          >
            <div className="space-y-5 overflow-y-auto pr-1">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#E5E3DC] pb-3.5 dark:border-white/10">
                <div>
                  <h3 className="text-sm font-extrabold text-[#09090B] dark:text-zinc-100">
                    Wallet & Relayer Control Center
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Manage active signer, transport mode & Solana Devnet PDAs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-[#09090B] dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 1. Transport Mode Switch (Live Devnet Relayer vs Stateful Mock Sandbox) */}
              <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                    <span className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                      Execution Transport
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                      mockMode
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'bg-[#34D399]/20 text-emerald-800 dark:text-[#34D399]'
                    }`}
                  >
                    {mockMode ? 'MOCK SANDBOX' : 'LIVE DEVNET RELAYER'}
                  </span>
                </div>

                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-zinc-400">
                  {mockMode
                    ? 'Running in-browser stateful simulation of all 6 API endpoints and 0x1775 guardrails.'
                    : 'Connected directly to FastAPI Gasless Relayer and broadcasting real transactions to Solana Devnet.'}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleMockMode(false)}
                    className={`rounded-lg border py-2 text-xs font-bold transition ${
                      !mockMode
                        ? 'border-[#34D399]/60 bg-[#34D399]/15 text-emerald-900 dark:text-[#34D399]'
                        : 'border-[#E5E3DC] bg-white/60 text-slate-500 dark:border-white/10 dark:bg-transparent dark:text-zinc-400'
                    }`}
                  >
                    Live Relayer
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMockMode(true)}
                    className={`rounded-lg border py-2 text-xs font-bold transition ${
                      mockMode
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-900 dark:text-amber-300'
                        : 'border-[#E5E3DC] bg-white/60 text-slate-500 dark:border-white/10 dark:bg-transparent dark:text-zinc-400'
                    }`}
                  >
                    Mock Sandbox
                  </button>
                </div>
              </div>

              {/* 2. Active Signer Wallet (Ephemeral Ed25519 vs Optional Phantom) */}
              <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {walletMode === 'ephemeral' ? (
                      <KeyRound className="h-4 w-4 text-amber-600 dark:text-amber-300" />
                    ) : (
                      <Wallet className="h-4 w-4 text-cyan-600 dark:text-cyan-300" />
                    )}
                    <span className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                      {walletMode === 'ephemeral'
                        ? 'Ephemeral Ed25519 Browser Wallet'
                        : 'Connected Phantom Wallet'}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-[#34D399]">
                    Slot 1 (Card Owner)
                  </span>
                </div>

                {/* Full Address + Copy */}
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#E5E3DC] bg-slate-100/80 px-3 py-2 font-mono text-[11px] text-[#09090B] dark:border-white/10 dark:bg-[#09090D] dark:text-zinc-200">
                  <span className="truncate">{activePubkey}</span>
                  <button
                    type="button"
                    onClick={handleCopyPubkey}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-[#E5E3DC] bg-white px-2 py-0.5 text-[10px] font-bold hover:border-[#FACC15] dark:border-white/10 dark:bg-white/[0.06]"
                  >
                    {copiedKey ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {walletMode === 'ephemeral' ? (
                    <>
                      <SnapButton
                        type="button"
                        variant="glass"
                        onClick={onRotateEphemeral}
                        className="flex-1 py-2"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Rotate Keypair</span>
                      </SnapButton>
                      <SnapButton
                        type="button"
                        variant="primary"
                        onClick={onConnectPhantom}
                        className="flex-1 py-2"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Connect Phantom</span>
                      </SnapButton>
                    </>
                  ) : (
                    <SnapButton
                      type="button"
                      variant="glass"
                      onClick={onSwitchToEphemeral}
                      className="w-full py-2"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Switch Back to Ephemeral Browser Keypair</span>
                    </SnapButton>
                  )}
                </div>
              </div>

              {/* 3. Verified Solana Devnet Anchors */}
              <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
                  <span className="text-xs font-bold text-[#09090B] dark:text-zinc-100">
                    Solana Devnet Protocol Anchors
                  </span>
                </div>

                <div className="mt-3 space-y-2 text-xs">
                  <a
                    href={`https://explorer.solana.com/address/${config.program_id}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg border border-[#E5E3DC] bg-white/90 px-3 py-2 font-mono text-[11px] text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-[#09090D] dark:text-zinc-300 dark:hover:border-white/25"
                  >
                    <span>Program ID</span>
                    <span className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300">
                      {config.program_id.slice(0, 6)}...{config.program_id.slice(-6)}
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>

                  <a
                    href={`https://explorer.solana.com/address/${config.vault_token_pda}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg border border-[#E5E3DC] bg-white/90 px-3 py-2 font-mono text-[11px] text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-[#09090D] dark:text-zinc-300 dark:hover:border-white/25"
                  >
                    <span>SPL Vault Escrow PDA</span>
                    <span className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300">
                      {config.vault_token_pda.slice(0, 6)}...
                      {config.vault_token_pda.slice(-6)}
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>

                  <a
                    href={`https://explorer.solana.com/address/${config.relayer_pubkey}?cluster=devnet`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between rounded-lg border border-[#E5E3DC] bg-white/90 px-3 py-2 font-mono text-[11px] text-[#09090B] transition hover:border-[#FACC15] dark:border-white/10 dark:bg-[#09090D] dark:text-zinc-300 dark:hover:border-white/25"
                  >
                    <span>Fee-Payer Relayer (Slot 0)</span>
                    <span className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300">
                      {config.relayer_pubkey.slice(0, 6)}...
                      {config.relayer_pubkey.slice(-6)}
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>
                </div>
              </div>
            </div>

            <div className="border-t border-[#E5E3DC] pt-3 text-center font-mono text-[10px] text-slate-500 dark:border-white/10 dark:text-zinc-500">
              SnapPass Protocol • Role-Pinned Gasless Architecture
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
