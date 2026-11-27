import React, { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

interface BlobNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  darkColor: string;
  lightColor: string;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

/**
 * 60fps Lightweight Ambient Canvas Background
 * Optimized with DPR cap (<= 1.5), Page Visibility API pause when tab is hidden,
 * mobile particle scaling (< 768px), and prefers-reduced-motion compliance.
 */
export const AmbientCanvasBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let animationFrameId = 0;
    let isRunning = false;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const configureCanvasDimensions = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    configureCanvasDimensions();

    const mouse = { x: width * 0.5, y: height * 0.35 };

    const handleResize = () => {
      configureCanvasDimensions();
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    const blobs: BlobNode[] = [
      {
        x: width * 0.2,
        y: height * 0.25,
        vx: 0.32,
        vy: 0.22,
        radius: Math.max(width, height) * 0.32,
        darkColor: 'rgba(250, 204, 21, 0.10)',
        lightColor: 'rgba(250, 204, 21, 0.18)',
      },
      {
        x: width * 0.78,
        y: height * 0.3,
        vx: -0.28,
        vy: 0.25,
        radius: Math.max(width, height) * 0.3,
        darkColor: 'rgba(34, 211, 238, 0.08)',
        lightColor: 'rgba(34, 211, 238, 0.12)',
      },
      {
        x: width * 0.5,
        y: height * 0.78,
        vx: 0.24,
        vy: -0.28,
        radius: Math.max(width, height) * 0.34,
        darkColor: 'rgba(52, 211, 153, 0.07)',
        lightColor: 'rgba(234, 179, 8, 0.12)',
      },
    ];

    const particleCount = width < 768 ? 16 : 32;
    const particles: FloatingParticle[] = Array.from(
      { length: particleCount },
      () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.42,
        vy: (Math.random() - 0.5) * 0.42,
        size: 1.2 + Math.random() * 1.8,
        alpha: 0.2 + Math.random() * 0.5,
      })
    );

    const drawFrame = (animate: boolean) => {
      const dark = isDarkRef.current;
      ctx.clearRect(0, 0, width, height);

      ctx.fillStyle = dark ? '#09090D' : '#FAF9F5';
      ctx.fillRect(0, 0, width, height);

      for (const blob of blobs) {
        if (animate) {
          blob.x += blob.vx;
          blob.y += blob.vy;
          if (blob.x < 0 || blob.x > width) blob.vx *= -1;
          if (blob.y < 0 || blob.y > height) blob.vy *= -1;
        }

        const grad = ctx.createRadialGradient(
          blob.x,
          blob.y,
          blob.radius * 0.05,
          blob.x,
          blob.y,
          blob.radius
        );
        grad.addColorStop(0, dark ? blob.darkColor : blob.lightColor);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(blob.x, blob.y, blob.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const p of particles) {
        if (animate) {
          p.x += p.vx;
          p.y += p.vy;

          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;

          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 150 && dist > 1) {
            p.x -= (dx / dist) * 0.32;
            p.y -= (dy / dist) * 0.32;
          }
        }

        ctx.fillStyle = dark
          ? `rgba(250, 204, 21, ${p.alpha * 0.55})`
          : `rgba(180, 130, 8, ${p.alpha * 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = () => {
      if (!isRunning) return;
      drawFrame(true);
      animationFrameId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion) {
        drawFrame(false);
        return;
      }
      if (!isRunning && !document.hidden) {
        isRunning = true;
        animationFrameId = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      isRunning = false;
      cancelAnimationFrame(animationFrameId);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <canvas ref={canvasRef} className="h-full w-full" />
      <div
        className="absolute inset-0 opacity-[0.14] dark:opacity-[0.16]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(250, 204, 21, 0.45) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
    </div>
  );
};
