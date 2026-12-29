import { useEffect } from 'react';
import { useDeviceCapability } from './hooks/useDeviceCapability';
import { useSceneStore } from './store/useSceneStore';

function formatBoolean(value: boolean): string {
  return value ? 'on' : 'off';
}

export default function App() {
  const look = useSceneStore((state) => state.look);
  const colorPreset = useSceneStore((state) => state.colorPreset);
  const colors = useSceneStore((state) => state.colors);
  const motion = useSceneStore((state) => state.motion);
  const touch = useSceneStore((state) => state.touch);
  const sidebarOpen = useSceneStore((state) => state.sidebarOpen);
  const capability = useDeviceCapability();

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--color-bg', colors.background);
    root.style.setProperty('--color-ink', colors.ink);
    root.style.setProperty('--color-liquid', colors.liquid);
    root.style.setProperty('--color-accent', colors.effectAccent);
  }, [colors]);

  return (
    <main className="flex h-svh w-screen flex-col justify-between overflow-hidden bg-canvas px-6 py-8 text-ink sm:px-12 sm:py-10">
      <header className="flex items-center justify-between">
        <span className="font-sans text-sm font-medium tracking-tight">Inkling</span>
        <span className="tabular-mono text-xs opacity-60">Phase 1 · Foundation</span>
      </header>

      <section className="mx-auto flex w-full max-w-4xl flex-col items-center text-center">
        <h1 className="editorial-display text-5xl sm:text-7xl md:text-[5.5rem]">
          Every big idea starts as an inkling.
        </h1>
        <p className="mt-6 max-w-xl font-sans text-sm leading-relaxed opacity-70 sm:text-base">
          Locked 100svh editorial shell, typography tokens, Zustand scene store, and
          device capability hooks are ready for the WebGL2 canvas phase.
        </p>
      </section>

      <section
        aria-label="Default store state readout"
        className="mx-auto grid w-full max-w-4xl grid-cols-2 gap-x-6 gap-y-4 border-t border-ink/15 pt-5 sm:grid-cols-4"
      >
        <div>
          <p className="font-sans text-xs opacity-55">Look &amp; Palette</p>
          <p className="tabular-mono mt-1 text-xs font-medium">
            {look} / {colorPreset}
          </p>
          <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
            <span
              className="h-3 w-3 rounded-full border border-ink/20"
              style={{ backgroundColor: colors.background }}
              title="background"
            />
            <span
              className="h-3 w-3 rounded-full border border-ink/20"
              style={{ backgroundColor: colors.ink }}
              title="ink"
            />
            <span
              className="h-3 w-3 rounded-full border border-ink/20"
              style={{ backgroundColor: colors.liquid }}
              title="liquid"
            />
            <span
              className="h-3 w-3 rounded-full border border-ink/20"
              style={{ backgroundColor: colors.effectAccent }}
              title="effectAccent"
            />
          </div>
        </div>

        <div>
          <p className="font-sans text-xs opacity-55">Motion</p>
          <p className="tabular-mono mt-1 text-xs font-medium">
            turn:{formatBoolean(motion.turn)} float:{formatBoolean(motion.float)}
          </p>
          <p className="tabular-mono text-xs opacity-70">
            pulse:{formatBoolean(motion.pulse)} follow:{formatBoolean(motion.followPointer)} ·{' '}
            {motion.speed.toFixed(1)}x
          </p>
        </div>

        <div>
          <p className="font-sans text-xs opacity-55">Touch &amp; Sidebar</p>
          <p className="tabular-mono mt-1 text-xs font-medium">
            touch:{formatBoolean(touch.enabled)} · i={touch.intensity.toFixed(2)} r=
            {touch.radius.toFixed(2)}
          </p>
          <p className="tabular-mono text-xs opacity-70">
            sidebar:{sidebarOpen ? 'open' : 'closed'}
          </p>
        </div>

        <div>
          <p className="font-sans text-xs opacity-55">Device Capability</p>
          <p className="tabular-mono mt-1 text-xs font-medium">
            {capability.isMobile ? 'mobile' : 'desktop'} · dpr&le;{capability.maxDpr}
          </p>
          <p className="tabular-mono text-xs opacity-70">
            reduced:{formatBoolean(capability.prefersReducedMotion)} · q=
            {capability.shaderQuality.toFixed(2)}
          </p>
        </div>
      </section>
    </main>
  );
}
