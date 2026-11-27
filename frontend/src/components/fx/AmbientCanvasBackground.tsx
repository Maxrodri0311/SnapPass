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
 * Combines Radiant Mesh soft blobs + interactive floating particles + subtle halftone grid overlay
 * Dynamically adapts palette between Dark Mode (Obsidian #09090D) and Light Mode (Warm Ivory #FAF9F5).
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

    let animationFrameId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: width * 0.5, y: height * 0.35 };

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    const blobs: BlobNode[] = [
      {
        x: width * 0.2,
        y: height * 0.25,
        vx: 0.35,
        vy: 0.25,
        radius: Math.max(width, height) * 0.32,
        darkColor: 'rgba(250, 204, 21, 0.11)', // Snap Yellow
        lightColor: 'rgba(250, 204, 21, 0.18)',
      },
      {
        x: width * 0.78,
        y: height * 0.3,
        vx: -0.3,
        vy: 0.28,
        radius: Math.max(width, height) * 0.3,
        darkColor: 'rgba(34, 211, 238, 0.08)', // Electric Cyan
        lightColor: 'rgba(34, 211, 238, 0.12)',
      },
      {
        x: width * 0.5,
        y: height * 0.78,
        vx: 0.25,
        vy: -0.32,
        radius: Math.max(width, height) * 0.34,
        darkColor: 'rgba(52, 211, 153, 0.07)', // Emerald Success
        lightColor: 'rgba(234, 179, 8, 0.12)',
      },
    ];

    const particles: FloatingParticle[] = Array.from({ length: 34 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: (Math.random() - 0.5) * 0.45,
      size: 1.2 + Math.random() * 2,
      alpha: 0.2 + Math.random() * 0.5,
    }));

    const render = () => {
      const dark = isDarkRef.current;
      ctx.clearRect(0, 0, width, height);

      // Base background fill
      ctx.fillStyle = dark ? '#09090D' : '#FAF9F5';
      ctx.fillRect(0, 0, width, height);

      // 1. Radiant Mesh Blobs
      for (const blob of blobs) {
        blob.x += blob.vx;
        blob.y += blob.vy;

        if (blob.x < 0 || blob.x > width) blob.vx *= -1;
        if (blob.y < 0 || blob.y > height) blob.vy *= -1;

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

      // 2. Interactive Floating Particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        // Subtle attraction/repulsion to cursor
        const dx = mouse.x - p.x;
        const dy = mouse.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 160 && dist > 1) {
          p.x -= (dx / dist) * 0.35;
          p.y -= (dy / dist) * 0.35;
        }

        ctx.fillStyle = dark
          ? `rgba(250, 204, 21, ${p.alpha * 0.55})`
          : `rgba(180, 130, 8, ${p.alpha * 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <canvas ref={canvasRef} className="h-full w-full" />
      {/* Subtle Halftone Dot Matrix Overlay */}
      <div
        className="absolute inset-0 opacity-[0.14] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(250, 204, 21, 0.45) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
    </div>
  );
};
