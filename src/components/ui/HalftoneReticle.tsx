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
            coords.textContent = `${touchTelemetry.localX.toFixed(2)}  ${touchTelemetry.localY.toFixed(2)}  ${touchTelemetry.localZ.toFixed(2)}`;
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
      className="pointer-events-none fixed left-0 top-0 z-30 -ml-3 -mt-3 flex items-center gap-2 transition-opacity duration-150"
      style={{ opacity: 0, willChange: 'transform, opacity' }}
    >
      <div className="relative h-6 w-6">
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-accent/80" />
        <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-accent/80" />
        <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-accent" />
      </div>
      <span
        ref={coordsRef}
        className="tabular-mono whitespace-nowrap rounded-full border border-ink/15 bg-canvas/85 px-2 py-0.5 text-[10px] tracking-tight text-ink backdrop-blur-sm"
      >
        0.00  0.00  0.00
      </span>
    </div>
  );
}
