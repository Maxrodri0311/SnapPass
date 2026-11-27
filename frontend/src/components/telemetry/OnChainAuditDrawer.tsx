import React, { useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  ActivityLogEntry,
  EntitlementResponse,
  ProtocolConfigResponse,
} from '../../types/api';
import { getApiBaseUrl } from '../../config/env';
import { shortenAddress } from '../../services/ephemeralWallet';

interface OnChainAuditDrawerProps {
  config: ProtocolConfigResponse | null;
  activePubkey: string;
  inspectedPlanId: string;
  inspectedEntitlement: EntitlementResponse | null;
  activityLogs: ActivityLogEntry[];
  onSelectPlanId?: (planId: string) => void;
}

export const OnChainAuditDrawer: React.FC<OnChainAuditDrawerProps> = ({
  config,
  activePubkey,
  inspectedPlanId,
  inspectedEntitlement,
  activityLogs,
  onSelectPlanId,
}) => {
  const [copiedCurl, setCopiedCurl] = useState(false);

  const merchant =
    config?.merchant_pubkey || 'AVxrvxEs4MmyoYKLhxP1PFG3NdYpvwX4cQ4tFFCHAwd4';
  const sdkEndpoint = `${getApiBaseUrl()}/api/v1/entitlements/${activePubkey}/${merchant}/${inspectedPlanId}`;
  const curlCommand = `curl -s "${sdkEndpoint}"`;

  const handleCopyCurl = () => {
    navigator.clipboard.writeText(curlCommand).catch(() => {});
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1800);
  };

  const registryRows = [
    {
      label: 'Anchor Program ID',
      address:
        config?.program_id || '9Zg8VjTxxAUHJycmZsJt27krSgPySbEuPn5habnnu8wv',
    },
    {
      label: 'Mock-USDC SPL Mint',
      address:
        config?.usdc_mint || '97RkWMrviy4exQQ2dezy1VGrFaQLep1iwGgKoMkUixLs',
    },
    {
      label: 'ProtocolConfig PDA (74 B)',
      address:
        config?.protocol_config_pda ||
        '6QzjKtREDz1rtvQDApAS4m3SvhjmXiiPm6QiSznU6ZAG',
    },
    {
      label: 'SPL Vault Escrow PDA',
      address:
        config?.vault_token_pda ||
        'C4AJpzoBHvHcYAaCtuKsBxPjFHpmDrThwywgrCJkZyGg',
    },
    {
      label: 'Gasless Relayer Fee-Payer',
      address:
        config?.relayer_pubkey ||
        '2qoPLfHtnu6wmqhLPLBVCwHkNadWHtHg8wd9mqs96QT9',
    },
    {
      label: 'Merchant Authority',
      address: merchant,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Row 1: 206-Byte PDA Binary Deserializer + Live Relayer Audit Trail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Left: Web2 Verifier SDK & Direct 206-Byte Borsh Deserializer */}
        <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E3DC] pb-3.5 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-amber-600 dark:text-[#FACC15]" />
              <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
                Web2 Verifier SDK — Direct 206-Byte PDA Deserializer
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              {(config?.plans || []).map((p) => (
                <button
                  key={p.plan_id}
                  type="button"
                  onClick={() => onSelectPlanId && onSelectPlanId(p.plan_id)}
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold transition ${
                    inspectedPlanId === p.plan_id
                      ? 'bg-[#FACC15] text-[#09090B]'
                      : 'border border-[#E5E3DC] bg-white/70 text-slate-600 dark:border-white/10 dark:bg-[#12121A] dark:text-slate-400'
                  }`}
                >
                  {p.plan_id}
                </button>
              ))}
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
            Any Web2 SaaS backend verifies active on-chain licenses in 1 REST
            call by deriving <code className="font-mono">[b"entitlement", payer, merchant, plan_id]</code>:
          </p>

          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#E5E3DC] bg-white px-3 py-2 font-mono text-[11px] text-[#09090B] dark:border-white/10 dark:bg-[#09090D] dark:text-[#22D3EE]">
            <span className="truncate">{curlCommand}</span>
            <button
              type="button"
              onClick={handleCopyCurl}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E3DC] bg-slate-100 px-2 py-1 text-[10px] font-bold text-[#09090B] hover:border-[#FACC15] dark:border-white/10 dark:bg-[#12121A] dark:text-slate-200"
            >
              {copiedCurl ? (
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

          <pre className="mt-3 max-h-60 overflow-auto rounded-xl border border-[#E5E3DC] bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-[#34D399] dark:border-white/10">
            {JSON.stringify(
              inspectedEntitlement || {
                active: false,
                valid: false,
                plan_id: inspectedPlanId,
                note: 'Unlock a module in Live Demo to inspect live 206-byte Borsh PDA fields',
              },
              null,
              2
            )}
          </pre>
        </div>

        {/* Right: Live Relayer Firewall & Solana Devnet Audit Trail */}
        <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between border-b border-[#E5E3DC] pb-3.5 dark:border-white/10">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
              <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
                Live Relayer Firewall & Solana Devnet Audit Trail
              </h3>
            </div>
            <span className="rounded-full border border-[#EAB308]/40 bg-[#FACC15]/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#09090B] dark:text-[#FACC15]">
              {activityLogs.length} events
            </span>
          </div>

          <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {activityLogs.length === 0 ? (
              <div className="rounded-xl border border-[#E5E3DC] bg-white/60 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#12121A]/60">
                No transactions relayed yet. Head to{' '}
                <strong className="text-[#09090B] dark:text-white">
                  Live Demo
                </strong>{' '}
                and mint a $5 Yellow Voucher to generate live Devnet proofs.
              </div>
            ) : (
              activityLogs.map((log) => (
                <div
                  key={log.id}
                  className={`rounded-xl border p-3 text-xs ${
                    log.status === 'blocked'
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-[#E5E3DC] bg-white/80 dark:border-white/10 dark:bg-[#12121A]/85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[#09090B] dark:text-white">
                      {log.status === 'blocked' ? (
                        <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-[#FACC15]" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-[#34D399]" />
                      )}
                      <span>{log.action}</span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                    {log.detail}
                  </p>

                  {log.explorerUrl && log.txSignature && (
                    <div className="mt-1.5 flex items-center justify-end">
                      <a
                        href={log.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-cyan-700 hover:underline dark:text-[#22D3EE]"
                      >
                        <span>
                          Solana Explorer ({shortenAddress(log.txSignature, 5)})
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Relayer Role-Pinning Security Matrix + Live Devnet Registry */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Relayer Security & Byte-Level PDA Invariants */}
        <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
          <div className="flex items-center gap-2 border-b border-[#E5E3DC] pb-3 dark:border-white/10">
            <Lock className="h-4 w-4 text-amber-600 dark:text-[#FACC15]" />
            <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
              Relayer Instruction Firewall & Role-Pinning Matrix
            </h3>
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-3 dark:border-white/10 dark:bg-[#12121A]/85">
              <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-[#34D399]">
                ✓ INVARIANT 1 • STRICT RELAYER ROLE-PINNING (PATCH #2)
              </span>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                Account Index <code className="font-mono">0</code> (<code className="font-mono">RELAYER_PUBKEY</code>) is verified to appear ONLY at{' '}
                <code className="font-mono">ix.accounts[0]</code> (<code className="font-mono">payer</code>) and is strictly forbidden in{' '}
                <code className="font-mono">ix.accounts[1..N]</code>.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-3 dark:border-white/10 dark:bg-[#12121A]/85">
              <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-[#FACC15]">
                ✓ INVARIANT 2 • ANTI FAKE-MINT VAULT PDA PINNING
              </span>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                Every token instruction pins <code className="font-mono">ProtocolConfig</code> (<code className="font-mono">[b"config"]</code>, 74 B) and verifies{' '}
                <code className="font-mono">vault_token_account</code> against{' '}
                <code className="font-mono">[b"vault", config.usdc_mint]</code>.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E3DC] bg-white/80 p-3 dark:border-white/10 dark:bg-[#12121A]/85">
              <span className="font-mono text-[11px] font-bold text-cyan-700 dark:text-[#22D3EE]">
                ✓ INVARIANT 3 • 8-BYTE ANCHOR DISCRIMINATOR WHITELIST
              </span>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                Only <code className="font-mono">claim_voucher_to_card</code>,{' '}
                <code className="font-mono">unlock_plan</code>, and{' '}
                <code className="font-mono">close_card</code> are permitted on{' '}
                <code className="font-mono">/api/v1/relay</code>.
              </p>
            </div>
          </div>
        </div>

        {/* Canonical Solana Devnet Address Registry */}
        <div className="snap-glass-panel rounded-2xl p-5 shadow-xl">
          <div className="flex items-center gap-2 border-b border-[#E5E3DC] pb-3 dark:border-white/10">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-[#34D399]" />
            <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
              Verified Solana Devnet Address Registry
            </h3>
          </div>

          <div className="mt-3 divide-y divide-[#E5E3DC] dark:divide-white/10">
            {registryRows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between py-2 text-xs"
              >
                <span className="font-medium text-slate-600 dark:text-slate-400">
                  {row.label}
                </span>
                <a
                  href={`https://explorer.solana.com/address/${row.address}?cluster=devnet`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#09090B] hover:text-amber-600 dark:text-slate-200 dark:hover:text-[#FACC15]"
                >
                  <span>{shortenAddress(row.address, 6)}</span>
                  <ExternalLink className="h-3 w-3 text-slate-400" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
