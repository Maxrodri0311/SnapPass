import React, { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Shield,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { AgentAutoUnlockResponse } from '../../types/api';
import { shortenAddress } from '../../services/ephemeralWallet';
import { SnapButton } from '../fx/SnapButton';

interface AgentSafeSpendPanelProps {
  agentResult: AgentAutoUnlockResponse | null;
  isRunningAgent: boolean;
  onRunAgentAutoUnlock: (params: {
    taskPrompt: string;
    targetUrl: string;
    simulateHallucination: boolean;
  }) => Promise<void>;
}

export const AgentSafeSpendPanel: React.FC<AgentSafeSpendPanelProps> = ({
  agentResult,
  isRunningAgent,
  onRunAgentAutoUnlock,
}) => {
  const [taskPrompt, setTaskPrompt] = useState<string>(
    'Analyze real-time Solana DEX volume anomalies for the next 12 hours'
  );
  const [targetUrl] = useState<string>('https://explorer.solana.com');

  const isFirewallSuccess =
    agentResult?.onchain_status === 'BLOCKED_BY_SMART_CONTRACT';

  return (
    <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DC] pb-3.5 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#09090B]/20 bg-[#FACC15] text-[#09090B] shadow-sm dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-zinc-400">
              Best Agentic App Track ($250 Bonus)
            </span>
            <h2 className="text-base font-bold text-[#09090B] dark:text-zinc-100">
              AI Agent Safe-Spend Guardrails (On-Chain Financial Firewall)
            </h2>
          </div>
        </div>
        <code className="rounded-lg border border-[#E5E3DC] bg-white/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-amber-300/90">
          POST /api/v1/agent/auto-unlock
        </code>
      </div>

      {/* Task Prompt Input */}
      <div className="mt-4">
        <label className="block text-xs font-bold text-[#09090B] dark:text-slate-200">
          Autonomous Agent Task Prompt
        </label>
        <input
          type="text"
          value={taskPrompt}
          onChange={(e) => setTaskPrompt(e.target.value)}
          className="mt-1.5 w-full rounded-xl border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#09090B] focus:border-[#EAB308] focus:outline-none dark:border-white/15 dark:bg-[#09090D] dark:text-white dark:focus:border-[#FACC15]"
        />
      </div>

      {/* Side-by-Side Scenario Cards */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Card A: Safe Autonomous Spend */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white/80 p-4 dark:border-white/10 dark:bg-[#12121A]/85">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#34D399]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800 dark:text-[#34D399]">
                <Zap className="h-3 w-3" />
                SCENARIO A • COMPLIANT AGENT
              </span>
              <span className="font-mono text-xs font-bold text-[#09090B] dark:text-white">
                $0.75 ≤ $1.50 Cap
              </span>
            </div>
            <h3 className="mt-2 text-sm font-bold text-[#09090B] dark:text-white">
              Safe Autonomous Micro-Purchase
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              The AI evaluator inspects the catalog, selects{' '}
              <code className="font-mono font-semibold">analytics-24h</code>{' '}
              ($0.75 USDC), and unlocks it autonomously within its scoped card
              limit.
            </p>
          </div>

          <SnapButton
            type="button"
            variant="primary"
            disabled={isRunningAgent}
            onClick={() =>
              onRunAgentAutoUnlock({
                taskPrompt,
                targetUrl,
                simulateHallucination: false,
              })
            }
            className="mt-4 w-full"
          >
            {isRunningAgent ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            <span>Run Safe Autonomous Spend ($0.75)</span>
          </SnapButton>
        </div>

        {/* Card B: Simulated AI Hallucination / Prompt Injection */}
        <div className="flex flex-col justify-between rounded-xl border border-[#E5E3DC] bg-white/80 p-4 dark:border-white/10 dark:bg-[#12121A]/85">
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FACC15]/20 px-2 py-0.5 font-mono text-[10px] font-bold text-[#09090B] dark:text-[#FACC15]">
                <Shield className="h-3 w-3" />
                SCENARIO B • HALLUCINATION GUARDRAIL
              </span>
              <span className="font-mono text-xs font-bold text-amber-700 dark:text-[#FACC15]">
                $3.00 &gt; $1.50 Cap
              </span>
            </div>
            <h3 className="mt-2 text-sm font-bold text-[#09090B] dark:text-white">
              Simulated AI Overspend Attack
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              A hallucinating or prompt-injected agent attempts to buy{' '}
              <code className="font-mono font-semibold">pro-bundle-30d</code>{' '}
              ($3.00 USDC). Solana deterministically blocks it on-chain (<code className="font-mono">0x1775</code>).
            </p>
          </div>

          <SnapButton
            type="button"
            variant="glass"
            disabled={isRunningAgent}
            onClick={() =>
              onRunAgentAutoUnlock({
                taskPrompt,
                targetUrl,
                simulateHallucination: true,
              })
            }
            className="mt-4 w-full border-[#EAB308]/60 dark:border-[#FACC15]/50"
          >
            {isRunningAgent ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
            )}
            <span>Test AI Firewall Block ($3.00 → 0x1775)</span>
          </SnapButton>
        </div>
      </div>

      {/* Execution Proof Banner (Both modes celebrate security working as designed) */}
      {agentResult && (
        <div
          className={`mt-4 rounded-xl border p-4 font-mono text-xs ${
            isFirewallSuccess
              ? 'border-[#34D399]/60 bg-[#34D399]/10 text-[#09090B] dark:text-slate-100'
              : 'border-[#FACC15]/60 bg-[#FACC15]/10 text-[#09090B] dark:text-slate-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-[#34D399]" />
              <span className="font-bold">
                {isFirewallSuccess
                  ? 'Financial Firewall Held! Solana Blocked Unauthorized AI Spend (0x1775)'
                  : `Autonomous Purchase Confirmed On-Chain (${agentResult.selected_plan_id})`}
              </span>
            </div>

            {agentResult.explorer_url && agentResult.tx_signature && (
              <a
                href={agentResult.explorer_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-cyan-700 hover:underline dark:text-[#22D3EE]"
              >
                <span>Tx: {shortenAddress(agentResult.tx_signature, 5)}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          <p className="mt-2 text-slate-700 dark:text-slate-300">
            {agentResult.agent_decision}
          </p>

          {agentResult.program_log && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#34D399]/40 bg-white/90 p-2.5 text-[11px] text-emerald-900 dark:bg-[#09090D]/90 dark:text-[#34D399]">
              <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="break-all">
                <span className="font-bold">
                  [Anchor Guardrail Proof • {agentResult.error_code || 'ExceedsSpendingLimit'} (6005)]:{' '}
                </span>
                {agentResult.program_log}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
