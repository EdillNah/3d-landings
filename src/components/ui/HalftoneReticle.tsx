import { useEffect, useRef } from 'react';
import { touchTelemetry } from '../../store/useSceneStore';

/**
 * Technical-editorial tracking reticle rendered over the hovered surface point
 * exclusively in halftone-dither mode. Driven directly via rAF DOM mutations
 * to keep 60 FPS with zero React re-renders.
 */
export function HalftoneReticle() {
  const reticleRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;

    const tick = (): void => {
      const el = reticleRef.current;
      const coords = coordsRef.current;
      if (el) {
        if (touchTelemetry.active) {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${touchTelemetry.screenX.toFixed(1)}px, ${touchTelemetry.screenY.toFixed(1)}px, 0)`;
          if (coords) {
            const fmt = (n: number): string => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`;
            coords.textContent = `${fmt(touchTelemetry.localX)}  ${fmt(touchTelemetry.localY)}  ${fmt(touchTelemetry.localZ)}`;
          }
        } else {
          el.style.opacity = '0';
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={reticleRef}
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-30 -ml-5 -mt-5 flex items-center transition-opacity duration-150"
      style={{ opacity: 0, willChange: 'transform, opacity' }}
    >
      {/* Target corner brackets + circular cursor ring (Gather-style TRACK/MARKS HUD) */}
      <div className="relative h-10 w-10">
        <span className="absolute left-0 top-0 h-2 w-2 border-l border-t border-accent/75" />
        <span className="absolute right-0 top-0 h-2 w-2 border-r border-t border-accent/75" />
        <span className="absolute bottom-0 left-0 h-2 w-2 border-b border-l border-accent/75" />
        <span className="absolute bottom-0 right-0 h-2 w-2 border-b border-r border-accent/75" />
        <span className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent/90" />
        <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
      </div>
      {/* Thin hairline link leading to signed 3D coordinate readout */}
      <span className="h-px w-4 bg-accent/55" />
      <span
        ref={coordsRef}
        className="tabular-mono whitespace-nowrap rounded-sm border border-ink/20 bg-canvas/85 px-1.5 py-0.5 text-[10px] tracking-tight text-ink backdrop-blur-sm"
      >
        +0.00  +0.00  +0.00
      </span>
    </div>
  );
}
