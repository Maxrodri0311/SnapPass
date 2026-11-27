import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { PublicKey, Transaction } from '@solana/web3.js';
import {
  Bot,
  CheckCircle2,
  Code2,
  CreditCard,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
} from 'lucide-react';
import {
  ActivityLogEntry,
  AgentAutoUnlockResponse,
  EntitlementResponse,
  MintVoucherResponse,
  ProtocolConfigResponse,
  TempCardResponse,
} from './types/api';
import { isMockModeEnabled, setMockModeEnabled } from './config/env';
import {
  getEphemeralSecretHex,
  getOrCreateEphemeralKeypair,
  getPhantomProvider,
  rotateEphemeralKeypair,
} from './services/ephemeralWallet';
import { extractApiErrorMessage, snapPassApi } from './services/apiClient';
import { MOCK_PROTOCOL_CONFIG } from './services/mockEngine';
import { HeaderBar } from './components/layout/HeaderBar';
import { LatamPainBanner } from './components/layout/LatamPainBanner';
import { VoucherRedeemPanel } from './components/voucher/VoucherRedeemPanel';
import { VirtualCardWidget } from './components/card/VirtualCardWidget';
import { MerchantCatalog } from './components/catalog/MerchantCatalog';
import { AgentSafeSpendPanel } from './components/agent/AgentSafeSpendPanel';
import { AmbientCanvasBackground } from './components/fx/AmbientCanvasBackground';
import { triggerSnapConfetti } from './components/fx/confetti';
import {
  LiveQuestBar,
  QuestProgressState,
} from './components/quest/LiveQuestBar';

const WalletControlDrawer = lazy(() =>
  import('./components/layout/WalletControlDrawer').then((m) => ({
    default: m.WalletControlDrawer,
  }))
);
const OnChainAuditDrawer = lazy(() =>
  import('./components/telemetry/OnChainAuditDrawer').then((m) => ({
    default: m.OnChainAuditDrawer,
  }))
);
const AssistantCommunityDrawer = lazy(() =>
  import('./components/assistant/AssistantCommunityDrawer').then((m) => ({
    default: m.AssistantCommunityDrawer,
  }))
);

export const App: React.FC = () => {
  const [mockMode, setMockMode] = useState<boolean>(() => isMockModeEnabled());
  const [activeTab, setActiveTab] = useState<'demo' | 'audit'>('demo');
  const [isWalletDrawerOpen, setIsWalletDrawerOpen] = useState(false);

  const [ephemeralKeypair, setEphemeralKeypair] = useState(() =>
    getOrCreateEphemeralKeypair()
  );
  const [walletMode, setWalletMode] = useState<'ephemeral' | 'phantom'>(
    'ephemeral'
  );
  const [phantomPubkey, setPhantomPubkey] = useState<PublicKey | null>(null);

  const [config, setConfig] = useState<ProtocolConfigResponse>(
    MOCK_PROTOCOL_CONFIG
  );
  const [card, setCard] = useState<TempCardResponse | null>(null);
  const [entitlements, setEntitlements] = useState<
    Record<string, EntitlementResponse>
  >({});
  const [lastMintedVoucher, setLastMintedVoucher] =
    useState<MintVoucherResponse | null>(null);
  const [agentResult, setAgentResult] =
    useState<AgentAutoUnlockResponse | null>(null);
  const [inspectedPlanId, setInspectedPlanId] =
    useState<string>('analytics-24h');
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [bannerAlert, setBannerAlert] = useState<{
    type: 'success' | 'guardrail' | 'error';
    message: string;
  } | null>(null);

  // Gamified Quest Progression Flags
  const [questMinted, setQuestMinted] = useState(false);
  const [questCardClaimed, setQuestCardClaimed] = useState(false);
  const [questUnlockedOrFirewall, setQuestUnlockedOrFirewall] = useState(false);
  const [questBurnedAndRefunded, setQuestBurnedAndRefunded] = useState(false);

  const [isMinting, setIsMinting] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [unlockingPlanId, setUnlockingPlanId] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isRunningAgent, setIsRunningAgent] = useState(false);

  const activePublicKey: PublicKey =
    walletMode === 'phantom' && phantomPubkey
      ? phantomPubkey
      : ephemeralKeypair.publicKey;
  const activePubkeyStr = activePublicKey.toBase58();

  const pushLog = useCallback(
    (entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>) => {
      setActivityLogs((prev) => [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
        },
        ...prev,
      ]);
    },
    []
  );

  const signTransaction = useCallback(
    async (tx: Transaction): Promise<Transaction> => {
      if (walletMode === 'phantom') {
        const provider = getPhantomProvider();
        if (!provider) {
          throw new Error('Phantom Wallet extension is not available.');
        }
        return provider.signTransaction(tx);
      }
      tx.partialSign(ephemeralKeypair);
      return tx;
    },
    [walletMode, ephemeralKeypair]
  );

  const refreshState = useCallback(async () => {
    try {
      const cfg = await snapPassApi.getConfig();
      setConfig(cfg);

      const cardRes = await snapPassApi.getCard(activePubkeyStr);
      setCard(cardRes);
      if (cardRes.exists && cardRes.is_active) {
        setQuestCardClaimed(true);
      }

      const entMap: Record<string, EntitlementResponse> = {};
      await Promise.all(
        cfg.plans.map(async (plan) => {
          const ent = await snapPassApi.getEntitlement(
            activePubkeyStr,
            cfg.merchant_pubkey,
            plan.plan_id
          );
          entMap[plan.plan_id] = ent;
          if (ent.valid) {
            setQuestUnlockedOrFirewall(true);
          }
        })
      );
      setEntitlements(entMap);
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      setBannerAlert({
        type: 'error',
        message: `${parsed.message}. You can toggle Mock Sandbox mode from the top-right status pill at any time.`,
      });
    }
  }, [activePubkeyStr]);

  useEffect(() => {
    refreshState();
  }, [refreshState, mockMode]);

  const handleToggleMockMode = (enabled: boolean) => {
    setMockModeEnabled(enabled);
    setMockMode(enabled);
    setBannerAlert({
      type: 'success',
      message: enabled
        ? 'Switched to Stateful Mock Sandbox (100% API_SPEC compliant).'
        : 'Switched to Live FastAPI Gasless Relayer + Solana Devnet.',
    });
  };

  const handleConnectPhantom = async () => {
    const provider = getPhantomProvider();
    if (!provider) {
      setBannerAlert({
        type: 'error',
        message:
          'Phantom extension not detected in this browser. SnapPass works out-of-the-box with your local Ephemeral Ed25519 keypair!',
      });
      return;
    }
    try {
      const resp = await provider.connect();
      setPhantomPubkey(resp.publicKey);
      setWalletMode('phantom');
      setBannerAlert({
        type: 'success',
        message: `Connected Phantom Wallet (${resp.publicKey
          .toBase58()
          .slice(0, 6)}...). Relayer still pays 100% of SOL gas!`,
      });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      setBannerAlert({
        type: 'error',
        message: parsed.message || 'Phantom connection cancelled.',
      });
    }
  };

  const handleSwitchToEphemeral = () => {
    setWalletMode('ephemeral');
    setBannerAlert({
      type: 'success',
      message: 'Switched back to zero-friction Ephemeral Browser Wallet.',
    });
  };

  const handleRotateEphemeral = () => {
    const fresh = rotateEphemeralKeypair();
    setEphemeralKeypair(fresh);
    setWalletMode('ephemeral');
    setBannerAlert({
      type: 'success',
      message: `Generated fresh Ephemeral Ed25519 Keypair: ${fresh.publicKey
        .toBase58()
        .slice(0, 8)}...`,
    });
  };

  const handleMintDemoVoucher =
    async (): Promise<MintVoucherResponse | null> => {
      setIsMinting(true);
      setBannerAlert(null);
      try {
        const res = await snapPassApi.mintDemoVoucher({
          amount_usdc: 5_000_000,
          ttl_secs: 86400,
        });
        setLastMintedVoucher(res);
        setQuestMinted(true);
        triggerSnapConfetti('voucher');
        pushLog({
          action: 'Minted $5.00 USDC Prepaid Voucher PDA',
          status: 'confirmed',
          detail: `Secret code ${res.secret_code} committed to VoucherAccount PDA (${res.voucher_pda.slice(
            0,
            8
          )}...)`,
          txSignature: res.tx_signature,
          explorerUrl: res.explorer_url,
        });
        return res;
      } catch (err) {
        const parsed = extractApiErrorMessage(err);
        setBannerAlert({ type: 'error', message: parsed.message });
        return null;
      } finally {
        setIsMinting(false);
      }
    };

  const handleClaimVoucherToCard = async (params: {
    secretCode: string;
    spendingLimitUsdc: number;
    cardTtlSecs: number;
  }) => {
    setIsClaiming(true);
    setBannerAlert(null);
    try {
      const res = await snapPassApi.claimVoucherToCard({
        config,
        ownerPubkey: activePublicKey,
        signTransaction,
        secretCode: params.secretCode,
        spendingLimitUsdc: params.spendingLimitUsdc,
        cardTtlSecs: params.cardTtlSecs,
      });

      setQuestCardClaimed(true);
      await refreshState();
      triggerSnapConfetti('voucher');
      const limitFmt = `$${(params.spendingLimitUsdc / 1_000_000).toFixed(2)}`;
      pushLog({
        action: 'Claimed Voucher → TempCardAccount PDA (Gasless)',
        status: 'confirmed',
        detail: `Funded virtual card for ${activePubkeyStr.slice(
          0,
          6
        )}... with per-tx spending_limit = ${limitFmt}`,
        txSignature: res.tx_signature,
        explorerUrl: res.explorer_url,
      });
      setBannerAlert({
        type: 'success',
        message: `Virtual Card funded gaslessly! Spending limit pinned on-chain at ${limitFmt} per transaction.`,
      });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      pushLog({
        action: 'Voucher Claim Rejected',
        status: 'blocked',
        detail: parsed.message,
        errorCode: parsed.errorCode,
      });
      setBannerAlert({ type: 'error', message: parsed.message });
    } finally {
      setIsClaiming(false);
    }
  };

  const handleUnlockPlan = async (planId: string) => {
    setUnlockingPlanId(planId);
    setBannerAlert(null);
    try {
      const res = await snapPassApi.unlockPlan({
        config,
        ownerPubkey: activePublicKey,
        signTransaction,
        planId,
      });

      setInspectedPlanId(planId);
      setQuestUnlockedOrFirewall(true);
      await refreshState();
      triggerSnapConfetti('unlock');
      pushLog({
        action: `Unlocked Plan '${planId}' → EntitlementPass PDA`,
        status: 'confirmed',
        detail: `Atomic USDC settlement from Vault PDA to Merchant Treasury. 206-byte license active.`,
        txSignature: res.tx_signature,
        explorerUrl: res.explorer_url,
      });
      setBannerAlert({
        type: 'success',
        message: `Unlocked '${planId}' in 1 click (0 SOL gas)! Inspect the 206-byte EntitlementPass PDA in the 'Under the Hood' view.`,
      });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      const isSpendingLimitGuardrail =
        parsed.errorCode === 'ExceedsSpendingLimit' ||
        parsed.message.includes('ExceedsSpendingLimit') ||
        parsed.message.includes('0x1775');

      if (isSpendingLimitGuardrail) {
        setQuestUnlockedOrFirewall(true);
      }

      pushLog({
        action: isSpendingLimitGuardrail
          ? `On-Chain Guardrail Verified on '${planId}' (0x1775)`
          : `Unlock Rejected on '${planId}'`,
        status: 'blocked',
        detail: parsed.message,
        errorCode: parsed.errorCode,
      });
      setBannerAlert({
        type: isSpendingLimitGuardrail ? 'guardrail' : 'error',
        message: isSpendingLimitGuardrail
          ? `On-Chain Guardrail Triggered — AnchorError 6005 (ExceedsSpendingLimit): Solana blocked '${planId}' because it exceeds your virtual card's per-tx spending cap!`
          : parsed.message,
      });
    } finally {
      setUnlockingPlanId(null);
    }
  };

  const handleCloseAndRefundCard = async () => {
    setIsClosing(true);
    setBannerAlert(null);
    try {
      const res = await snapPassApi.closeCard({
        config,
        ownerPubkey: activePublicKey,
        signTransaction,
      });

      setQuestBurnedAndRefunded(true);
      await refreshState();
      triggerSnapConfetti('refund');
      pushLog({
        action: 'Closed Virtual Card & Refunded Unspent USDC',
        status: 'confirmed',
        detail: `TempCardAccount deactivated (balance = $0.00) and remaining Mock-USDC returned from Vault PDA.`,
        txSignature: res.tx_signature,
        explorerUrl: res.explorer_url,
      });
      setBannerAlert({
        type: 'success',
        message:
          'Virtual Card closed and remaining Mock-USDC refunded on-chain!',
      });
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      setBannerAlert({ type: 'error', message: parsed.message });
    } finally {
      setIsClosing(false);
    }
  };

  const handleRunAgentAutoUnlock = async (params: {
    taskPrompt: string;
    targetUrl: string;
    simulateHallucination: boolean;
  }) => {
    setIsRunningAgent(true);
    setBannerAlert(null);
    try {
      const res = await snapPassApi.agentAutoUnlock(
        {
          task_prompt: params.taskPrompt,
          target_url: params.targetUrl,
          agent_card_secret_key_hex:
            walletMode === 'ephemeral'
              ? getEphemeralSecretHex(ephemeralKeypair)
              : undefined,
          simulate_hallucination: params.simulateHallucination,
        },
        activePubkeyStr
      );

      setAgentResult(res);
      setQuestUnlockedOrFirewall(true);
      await refreshState();

      if (res.onchain_status === 'UNLOCKED') {
        setInspectedPlanId(res.selected_plan_id);
        triggerSnapConfetti('unlock');
        pushLog({
          action: `AI Agent Safe-Spend: Unlocked '${res.selected_plan_id}'`,
          status: 'confirmed',
          detail: res.agent_decision,
          txSignature: res.tx_signature,
          explorerUrl: res.explorer_url,
        });
      } else {
        pushLog({
          action: `AI Agent Overspend Blocked On-Chain (${res.error_code || '0x1775'})`,
          status: 'blocked',
          detail: `${res.agent_decision} — ${res.program_log || ''}`,
          errorCode: res.error_code,
        });
        setBannerAlert({
          type: 'guardrail',
          message:
            'On-Chain Guardrail Triggered — AnchorError 6005 (ExceedsSpendingLimit): Solana blocked the hallucinating AI agent from overspending your card!',
        });
      }
    } catch (err) {
      const parsed = extractApiErrorMessage(err);
      setBannerAlert({ type: 'error', message: parsed.message });
    } finally {
      setIsRunningAgent(false);
    }
  };

  const scrollToSection = (elementId: string) => {
    setActiveTab('demo');
    setTimeout(() => {
      const el = document.getElementById(elementId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
  };

  const handleInspectPlanInAuditTab = (planId: string) => {
    setInspectedPlanId(planId);
    setActiveTab('audit');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const questProgress: QuestProgressState = {
    mintedVoucher: questMinted || Boolean(lastMintedVoucher),
    activatedCard:
      questCardClaimed || Boolean(card?.exists && card?.is_active),
    unlockedOrTestedFirewall: questUnlockedOrFirewall,
    burnedAndRefunded:
      questBurnedAndRefunded || Boolean(card?.exists && !card?.is_active),
  };

  const unlockedPlanIds = Object.values(entitlements)
    .filter((e) => e.valid)
    .map((e) => e.plan_id);

  return (
    <div className="relative min-h-screen pb-24 text-[#09090B] transition-colors dark:text-zinc-100">
      <AmbientCanvasBackground />

      {/* Minimalist Single-Row Sticky Navbar */}
      <HeaderBar
        activeTab={activeTab}
        txCount={activityLogs.length}
        activePubkey={activePubkeyStr}
        mockMode={mockMode}
        onSelectTab={(tab) => setActiveTab(tab)}
        onJumpToAiGuardrails={() => scrollToSection('snap-agent-section')}
        onStartDemo={() => scrollToSection('snap-voucher-panel')}
        onOpenWalletDrawer={() => setIsWalletDrawerOpen(true)}
      />

      {/* Slide-Over Control & Wallet Drawer (Lazy-Loaded) */}
      <Suspense fallback={null}>
        <WalletControlDrawer
          isOpen={isWalletDrawerOpen}
          onClose={() => setIsWalletDrawerOpen(false)}
          walletMode={walletMode}
          activePubkey={activePubkeyStr}
          mockMode={mockMode}
          onToggleMockMode={handleToggleMockMode}
          onConnectPhantom={handleConnectPhantom}
          onSwitchToEphemeral={handleSwitchToEphemeral}
          onRotateEphemeral={handleRotateEphemeral}
          config={config}
        />
      </Suspense>

      {/* Monumental Centered Open Hero */}
      <LatamPainBanner
        onStartQuickDemo={() => scrollToSection('snap-voucher-panel')}
        onOpenUnderTheHood={() => setActiveTab('audit')}
      />

      {/* Mobile-Only Segmented Switcher (Desktop uses Navbar links) */}
      <div className="mx-auto mt-3 flex justify-center px-4 md:hidden">
        <div className="inline-flex rounded-xl border border-[#E5E3DC] bg-white/80 p-1 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => setActiveTab('demo')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
              activeTab === 'demo'
                ? 'bg-[#FACC15] text-[#09090B] dark:bg-amber-400/20 dark:text-amber-200'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Live Demo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
              activeTab === 'audit'
                ? 'bg-[#FACC15] text-[#09090B] dark:bg-amber-400/20 dark:text-amber-200'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Under the Hood ({activityLogs.length})</span>
          </button>
        </div>
      </div>

      {/* Global Feedback / Guardrail Banner */}
      {bannerAlert && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold shadow-sm ${
              bannerAlert.type === 'success'
                ? 'border-[#34D399]/60 bg-[#34D399]/15 text-emerald-950 dark:text-[#34D399]'
                : bannerAlert.type === 'guardrail'
                ? 'border-[#EAB308] bg-[#FACC15]/20 text-[#09090B] dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200'
                : 'border-rose-500/50 bg-rose-500/15 text-rose-900 dark:text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {bannerAlert.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : bannerAlert.type === 'guardrail' ? (
                <ShieldCheck className="h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0" />
              )}
              <span>{bannerAlert.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerAlert(null)}
              className="ml-4 text-xs opacity-75 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area Switched by Tab */}
      <main className="mx-auto mt-6 max-w-7xl space-y-5 px-4 sm:px-6">
        {activeTab === 'demo' ? (
          <>
            {/* Discreet Quick-Jump Pill Bar for Effortless Section Navigation */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => scrollToSection('snap-voucher-panel')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#FACC15] hover:text-[#09090B] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <Ticket className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                <span>1. Voucher</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('snap-card-section')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#FACC15] hover:text-[#09090B] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <CreditCard className="h-3.5 w-3.5 text-emerald-600 dark:text-[#34D399]" />
                <span>2. Virtual Card</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('snap-catalog-section')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#FACC15] hover:text-[#09090B] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <Layers className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
                <span>3. SaaS Catalog</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('snap-agent-section')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E3DC] bg-white/80 px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#FACC15] hover:text-[#09090B] dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-zinc-300 dark:hover:border-white/20 dark:hover:text-white"
              >
                <Bot className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                <span>4. AI Guardrail</span>
              </button>
            </div>

            {/* Collapsible Interactive 4-Step Gamified Judge Quest Bar */}
            <LiveQuestBar
              progress={questProgress}
              onSelectQuestFocus={(step) => {
                if (step === 1) scrollToSection('snap-voucher-panel');
                else if (step === 2 || step === 4)
                  scrollToSection('snap-card-section');
                else scrollToSection('snap-agent-section');
              }}
            />

            {/* Row 1: Symmetrical 2-Column Layout (Voucher Redeem + 3D Holographic Virtual Card) */}
            <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <VoucherRedeemPanel
                  lastMintedVoucher={lastMintedVoucher}
                  isMinting={isMinting}
                  isClaiming={isClaiming}
                  onMintDemoVoucher={handleMintDemoVoucher}
                  onClaimVoucherToCard={handleClaimVoucherToCard}
                />
              </div>
              <div id="snap-card-section" className="lg:col-span-6">
                <VirtualCardWidget
                  card={card}
                  isClosing={isClosing}
                  onCloseAndRefundCard={handleCloseAndRefundCard}
                />
              </div>
            </div>

            {/* Row 2: 3 Equal-Height MerchantPlan Cards */}
            <div id="snap-catalog-section">
              <MerchantCatalog
                plans={config.plans}
                card={card}
                entitlements={entitlements}
                unlockingPlanId={unlockingPlanId}
                selectedInspectPlanId={inspectedPlanId}
                onUnlockPlan={handleUnlockPlan}
                onInspectPlanInAuditTab={handleInspectPlanInAuditTab}
              />
            </div>

            {/* Row 3: AI Agent Safe-Spend Guardrails (Side-by-Side Comparison) */}
            <div id="snap-agent-section">
              <AgentSafeSpendPanel
                agentResult={agentResult}
                isRunningAgent={isRunningAgent}
                onRunAgentAutoUnlock={handleRunAgentAutoUnlock}
              />
            </div>
          </>
        ) : (
          <Suspense fallback={null}>
            <OnChainAuditDrawer
              config={config}
              activePubkey={activePubkeyStr}
              inspectedPlanId={inspectedPlanId}
              inspectedEntitlement={entitlements[inspectedPlanId] || null}
              activityLogs={activityLogs}
              onSelectPlanId={(id) => setInspectedPlanId(id)}
            />
          </Suspense>
        )}
      </main>

      {/* Right-Edge Vertical Tab & Slide-Over Drawer for SnapPass AI & Community (Lazy-Loaded) */}
      <Suspense fallback={null}>
        <AssistantCommunityDrawer
          walletMode={walletMode}
          ownerPubkey={activePubkeyStr}
          cardBalanceUsdc={card?.balance_usdc ?? 0}
          cardSpendingLimitUsdc={card?.spending_limit_usdc ?? 0}
          unlockedPlans={unlockedPlanIds}
          programId={config.program_id}
        />
      </Suspense>
    </div>
  );
};

export default App;
