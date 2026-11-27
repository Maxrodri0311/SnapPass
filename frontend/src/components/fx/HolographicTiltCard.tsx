import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

interface HolographicTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
  glareOpacity?: number;
}

/**
 * React Bits-inspired 3D Tilted Card with interactive holographic foil sheen
 * that tracks cursor coordinates in real time.
 */
export const HolographicTiltCard: React.FC<HolographicTiltCardProps> = ({
  children,
  className = '',
  maxTiltDeg = 9,
  glareOpacity = 0.24,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({
    rotateX: 0,
    rotateY: 0,
    glareX: 50,
    glareY: 50,
    isHovered: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    const rotateY = (relX - 0.5) * maxTiltDeg * 2;
    const rotateX = (0.5 - relY) * maxTiltDeg * 2;

    setTilt({
      rotateX,
      rotateY,
      glareX: Math.round(relX * 100),
      glareY: Math.round(relY * 100),
      isHovered: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({
      rotateX: 0,
      rotateY: 0,
      glareX: 50,
      glareY: 50,
      isHovered: false,
    });
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '1100px' }}
      className={`relative ${className}`}
    >
      <motion.div
        animate={{
          rotateX: tilt.rotateX,
          rotateY: tilt.rotateY,
          scale: tilt.isHovered ? 1.012 : 1,
        }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }}
        style={{ transformStyle: 'preserve-3d' }}
        className="relative h-full w-full"
      >
        {children}

        {/* Interactive Iridescent Foil Glare Overlay */}
        <div
          className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-300"
          style={{
            opacity: tilt.isHovered ? glareOpacity : 0,
            background: `radial-gradient(circle at ${tilt.glareX}% ${tilt.glareY}%, rgba(250, 204, 21, 0.55), rgba(34, 211, 238, 0.35) 38%, rgba(52, 211, 153, 0.15) 65%, transparent 85%)`,
            mixBlendMode: 'screen',
          }}
        />
      </motion.div>
    </div>
  );
};
