import React, { useState } from 'react';
import { motion } from 'framer-motion';

export type SnapButtonVariant = 'primary' | 'glass' | 'danger';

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
 * Interactive SnapPass Button with:
 * - `primary`: Snap Yellow (#FACC15), dark obsidian ink (#09090B), subtle neo-brutalist tactile offset shadow + neon hover glow
 * - `glass`: Translucent frosted glass surface for secondary actions
 * - `danger`: Rose/Red alert button for burn/overspend simulations
 * - Optional React Bits-inspired `ClickSpark` radial burst on click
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

  const variantClasses: Record<SnapButtonVariant, string> = {
    primary:
      'bg-[#FACC15] text-[#09090B] border border-[#09090B] font-bold shadow-[2px_2px_0px_#09090B] dark:border-[#FACC15] dark:shadow-[0_0_18px_rgba(250,204,21,0.22)] hover:brightness-105 hover:shadow-[0_0_24px_rgba(250,204,21,0.42)]',
    glass:
      'bg-white/75 text-[#09090B] border border-[#E5E3DC] dark:bg-[#12121A]/80 dark:text-slate-100 dark:border-slate-700/80 backdrop-blur-md font-semibold hover:border-[#FACC15]/60',
    danger:
      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40 font-bold hover:bg-rose-500/25',
  };

  return (
    <motion.button
      whileHover={disabled ? undefined : { y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      disabled={disabled}
      onClick={handleClick}
      className={`relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-xl px-4 py-2.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-45 ${variantClasses[variant]} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}

      {/* ClickSpark Radial Micro-Particles */}
      {sparks.map((spark) => {
        const dx = Math.cos(spark.angle) * 26;
        const dy = Math.sin(spark.angle) * 26;
        return (
          <motion.span
            key={spark.id}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: dx, y: dy, opacity: 0, scale: 0.2 }}
            transition={{ duration: 0.42, ease: 'easeOut' }}
            style={{ left: spark.x, top: spark.y }}
            className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FACC15] shadow-[0_0_6px_#FACC15]"
          />
        );
      })}
    </motion.button>
  );
};
