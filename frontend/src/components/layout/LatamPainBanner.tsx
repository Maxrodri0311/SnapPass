import React from 'react';
import { ArrowRight, Code2, Sparkles } from 'lucide-react';
import { SnapButton } from '../fx/SnapButton';

interface LatamPainBannerProps {
  onStartQuickDemo: () => void;
  onOpenUnderTheHood: () => void;
}

export const LatamPainBanner: React.FC<LatamPainBannerProps> = ({
  onStartQuickDemo,
  onOpenUnderTheHood,
}) => {
  return (
    <section className="mx-auto max-w-5xl px-4 pb-4 pt-10 text-center sm:px-6 sm:pt-14">
      {/* Top Pill */}
      <div className="inline-flex items-center gap-2 rounded-full border border-[#EAB308]/45 bg-[#FACC15]/15 px-3.5 py-1 font-mono text-[11px] font-bold tracking-wider text-[#09090B] dark:border-white/10 dark:bg-white/[0.04] dark:text-amber-300/90">
        <Sparkles className="h-3.5 w-3.5 text-[#EAB308] dark:text-amber-300" />
        <span>SOLANA DEVNET • GASLESS • 0% FX CARD TAX</span>
      </div>

      {/* Monumental Centered Headline */}
      <h1 className="mx-auto mt-5 max-w-4xl text-4xl font-bold tracking-tight text-[#09090B] dark:text-zinc-100 sm:text-5xl lg:text-6xl lg:leading-[1.12]">
        Stop paying +30% card taxes for SaaS.{' '}
        <span className="bg-gradient-to-r from-amber-600 via-amber-500 to-emerald-600 bg-clip-text text-transparent dark:from-amber-300 dark:via-yellow-200 dark:to-cyan-300">
          Pay with 1-click prepaid cards on Solana.
        </span>
      </h1>

      {/* Clean 2-Line Centered Subtitle */}
      <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-base">
        Redeem a prepaid USDC voucher into a disposable, spending-capped virtual
        card PDA. Unlock SaaS features or sandbox autonomous AI agents with zero
        SOL gas.
      </p>

      {/* Two Centered Pill Buttons */}
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <SnapButton
          variant="hero"
          onClick={onStartQuickDemo}
          className="rounded-full px-6 py-3 text-xs sm:text-sm"
        >
          <span>Start 60-Second Demo</span>
          <ArrowRight className="h-4 w-4" />
        </SnapButton>

        <SnapButton
          variant="glass"
          onClick={onOpenUnderTheHood}
          className="rounded-full px-5 py-3 text-xs sm:text-sm"
        >
          <Code2 className="h-4 w-4" />
          <span>Under the Hood</span>
        </SnapButton>
      </div>

      {/* Micro-Line Below CTAs */}
      <p className="mt-3.5 font-mono text-[11px] text-slate-500 dark:text-zinc-500">
        Zero SOL gas • No extension needed • 4 Solana tracks live
      </p>
    </section>
  );
};
