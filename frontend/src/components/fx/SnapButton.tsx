import React, { useState } from 'react';
import { motion } from 'framer-motion';

export type SnapButtonVariant = 'primary' | 'hero' | 'glass' | 'danger';

interface SnapButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SnapButtonVariant;
  enableClickSpark?: boolean;
  children: React.ReactNode;
}

interface SparkParticle {
  id: number;
  x: number;
  y: number;
  angle: number;
}

/**
 * Interactive SnapPass Neo-Brutalist Button:
 * - Light Mode: Crisp Snap Yellow (#FACC15) + dark obsidian ink (#09090B) + 2px offset shadow
 * - Dark Mode: High-punch satin gold (#F5C451) + #09090B bold ink + 1.5px #FEF08A border
 *   and neo-brutalist offset shadow `dark:shadow-[3px_3px_0px_rgba(250,204,21,0.35)]`;
 *   `glass` uses #14141C surface with crisp `border-amber-400/50` and `text-amber-300`.
 */
export const SnapButton: React.FC<SnapButtonProps> = ({
  variant = 'primary',
  enableClickSpark = true,
  className = '',
  onClick,
  disabled,
  children,
  ...rest
}) => {
  const [sparks, setSparks] = useState<SparkParticle[]>([]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled && enableClickSpark) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const baseId = Date.now();
      const burst: SparkParticle[] = Array.from({ length: 8 }, (_, idx) => ({
        id: baseId + idx,
        x: clickX,
        y: clickY,
        angle: (idx * Math.PI * 2) / 8,
      }));
      setSparks((prev) => [...prev, ...burst]);
      setTimeout(() => {
        setSparks((prev) => prev.filter((s) => s.id < baseId));
      }, 460);
    }

    if (onClick) {
      onClick(e);
    }
  };

  const disabledClasses =
    'disabled:cursor-not-allowed disabled:bg-slate-200/70 disabled:text-slate-400 disabled:border-slate-300/70 disabled:shadow-none dark:disabled:bg-white/5 dark:disabled:text-zinc-500 dark:disabled:border-white/10 dark:disabled:shadow-none disabled:opacity-70';

  const variantClasses: Record<SnapButtonVariant, string> = {
    primary:
      'bg-[#FACC15] text-[#09090B] border border-[#09090B] font-bold shadow-[2px_2px_0px_#09090B] hover:brightness-105 dark:bg-[#F5C451] dark:text-[#09090B] dark:border-[1.5px] dark:border-[#FEF08A] dark:shadow-[3px_3px_0px_rgba(250,204,21,0.35)] dark:hover:-translate-y-0.5 dark:hover:bg-[#FACC15]',
    hero:
      'bg-[#FACC15] text-[#09090B] border border-[#09090B] font-bold shadow-[2px_2px_0px_#09090B] hover:brightness-105 dark:bg-[#F5C451] dark:text-[#09090B] dark:border-[1.5px] dark:border-[#FEF08A] dark:shadow-[3px_3px_0px_rgba(250,204,21,0.35)] dark:hover:-translate-y-0.5 dark:hover:bg-[#FACC15]',
    glass:
      'bg-white/80 text-[#09090B] border border-[#E5E3DC] font-semibold hover:border-[#FACC15] dark:bg-[#14141C] dark:text-amber-300 dark:border-amber-400/50 backdrop-blur-md dark:hover:bg-[#1A1A26] dark:hover:border-amber-300',
    danger:
      'bg-rose-500/15 text-rose-700 border border-rose-500/40 font-bold hover:bg-rose-500/25 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/40 dark:hover:bg-rose-500/25',
  };

  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      disabled={disabled}
      onClick={handleClick}
      className={`relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl px-4 py-2.5 text-xs transition ${variantClasses[variant]} ${disabledClasses} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}

      {/* ClickSpark Radial Micro-Particles */}
      {sparks.map((spark) => {
        const dx = Math.cos(spark.angle) * 24;
        const dy = Math.sin(spark.angle) * 24;
        return (
          <motion.span
            key={spark.id}
            initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }}
            animate={{ x: dx, y: dy, opacity: 0, scale: 0.2 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            style={{ left: spark.x, top: spark.y }}
            className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300"
          />
        );
      })}
    </motion.button>
  );
};
