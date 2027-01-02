import { useEffect, useRef } from 'react';
import { useDeviceCapability } from '../../hooks/useDeviceCapability';
import { DEFAULT_COLORS, useSceneStore } from '../../store/useSceneStore';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface WakePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return { r: 245, g: 244, b: 240 };
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return { r: 245, g: 244, b: 240 };
  }
  return { r, g, b };
}

function lerpRgb(curr: Rgb, target: Rgb, alpha: number): void {
  curr.r += (target.r - curr.r) * alpha;
  curr.g += (target.g - curr.g) * alpha;
  curr.b += (target.b - curr.b) * alpha;
}

function rgba(c: Rgb, a: number): string {
  return `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${a.toFixed(3)})`;
}

/**
 * Featherweight z-0 2D canvas fluid ink backdrop synchronized live with Zustand.
 * Frees the single WebGL2 budget exclusively for the centerpiece sculpture & shaders.
 */
export function FluidBackdrop2D() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const capability = useDeviceCapability();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let width = 1;
    let height = 1;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const bg = hexToRgb(DEFAULT_COLORS.background);
    const liquid = hexToRgb(DEFAULT_COLORS.liquid);
    const accent = hexToRgb(DEFAULT_COLORS.effectAccent);
    const puffs: WakePuff[] = [];

    let ptrX = 0.5;
    let ptrY = 0.5;
    let lastPtrX = 0.5;
    let lastPtrY = 0.5;
    let hasPtr = false;

    const resize = (): void => {
      const dpr = capability.isMobile ? 0.75 : 1;
      width = Math.max(1, Math.floor(window.innerWidth * dpr));
      height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.width = width;
      canvas.height = height;
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (capability.prefersReducedMotion || capability.isCoarsePointer) return;
      const nx = event.clientX / Math.max(window.innerWidth, 1);
      const ny = event.clientY / Math.max(window.innerHeight, 1);
      if (!hasPtr) {
        lastPtrX = nx;
        lastPtrY = ny;
        hasPtr = true;
      }
      const dx = nx - lastPtrX;
      const dy = ny - lastPtrY;
      const speed = Math.hypot(dx, dy);
      if (speed > 0.004 && puffs.length < 28) {
        puffs.push({
          x: nx,
          y: ny,
          vx: dx * 0.42,
          vy: dy * 0.42,
          radius: 0.14 + Math.min(speed * 1.4, 0.14),
          life: 0,
          maxLife: 1.65,
        });
      }
      lastPtrX = nx;
      lastPtrY = ny;
      ptrX = nx;
      ptrY = ny;
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const drawBlob = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      angle: number,
      color: Rgb,
      alpha: number
    ): void => {
      ctx.save();
      ctx.translate(cx * width, cy * height);
      ctx.rotate(angle);
      ctx.scale(1, ry / Math.max(rx, 0.001));
      const r = rx * Math.max(width, height);
      const grad = ctx.createRadialGradient(0, 0, r * 0.06, 0, 0, r);
      grad.addColorStop(0, rgba(color, alpha));
      grad.addColorStop(0.55, rgba(color, alpha * 0.42));
      grad.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number): void => {
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const store = useSceneStore.getState();
      const speedMul = capability.prefersReducedMotion
        ? 0.08
        : Math.max(0.2, store.motion.speed);
      elapsed += dt * speedMul;

      const colorAlpha = 1 - Math.exp(-dt * 7.5);
      lerpRgb(bg, hexToRgb(store.colors.background), colorAlpha);
      lerpRgb(liquid, hexToRgb(store.colors.liquid), colorAlpha);
      lerpRgb(accent, hexToRgb(store.colors.effectAccent), colorAlpha);

      const bgLuma = (0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b) / 255;
      const isDark = bgLuma < 0.25;
      const inkStrength = isDark ? 0.36 : 0.16;

      ctx.fillStyle = rgba(bg, 1);
      ctx.fillRect(0, 0, width, height);

      // Ambient swirling organic fluid plumes drifting behind title & sculpture
      const t = elapsed * 0.32;
      const pShiftX = capability.prefersReducedMotion ? 0 : (ptrX - 0.5) * 0.06;
      const pShiftY = capability.prefersReducedMotion ? 0 : (ptrY - 0.5) * 0.04;

      drawBlob(
        0.22 + Math.sin(t * 0.9) * 0.11 + pShiftX,
        0.58 + Math.cos(t * 0.7) * 0.12 + pShiftY,
        0.34 + Math.sin(t * 1.1) * 0.04,
        0.24,
        t * 0.3,
        liquid,
        inkStrength * 1.25
      );
      drawBlob(
        0.78 + Math.cos(t * 0.8 + 1.2) * 0.12 - pShiftX * 0.7,
        0.46 + Math.sin(t * 0.65 + 0.8) * 0.14 + pShiftY * 0.8,
        0.36,
        0.22,
        -t * 0.25,
        accent,
        inkStrength * 1.05
      );
      drawBlob(
        0.5 + Math.sin(t * 0.55 + 2.4) * 0.18,
        0.78 + Math.cos(t * 0.85) * 0.09,
        0.42,
        0.19,
        Math.sin(t * 0.4) * 0.5,
        liquid,
        inkStrength * 0.85
      );
      drawBlob(
        0.64 + Math.sin(t * 0.72 + 4.1) * 0.14,
        0.24 + Math.cos(t * 0.62) * 0.1,
        0.28,
        0.18,
        t * 0.22,
        accent,
        inkStrength * 0.52
      );

      // Interactive fluid wake trail generated by pointer movement
      for (let i = puffs.length - 1; i >= 0; i--) {
        const puff = puffs[i];
        puff.life += dt;
        if (puff.life >= puff.maxLife) {
          puffs.splice(i, 1);
          continue;
        }
        puff.x += puff.vx * dt;
        puff.y += puff.vy * dt;
        puff.vx *= Math.pow(0.18, dt);
        puff.vy *= Math.pow(0.18, dt);
        const progress = puff.life / puff.maxLife;
        const fade = Math.sin(progress * Math.PI) * (1 - progress * 0.45);
        drawBlob(
          puff.x,
          puff.y,
          puff.radius * (0.85 + progress * 0.55),
          puff.radius * (0.65 + progress * 0.45),
          progress * 1.2,
          i % 2 === 0 ? accent : liquid,
          fade * (isDark ? 0.24 : 0.13)
        );
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [capability.isCoarsePointer, capability.isMobile, capability.prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
