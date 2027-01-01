import { ArrowUpRight, Sparkles } from 'lucide-react';
import { LOOK_PRESETS, useSceneStore } from '../../store/useSceneStore';

export function EditorialOverlay() {
  const look = useSceneStore((state) => state.look);
  const touchEnabled = useSceneStore((state) => state.touch.enabled);
  const setLook = useSceneStore((state) => state.setLook);
  const setSidebarOpen = useSceneStore((state) => state.setSidebarOpen);
  const applyColorPreset = useSceneStore((state) => state.applyColorPreset);

  const activeLookLabel = LOOK_PRESETS.find((item) => item.id === look)?.label ?? 'Chrome';

  const handlePreviewHalftone = (): void => {
    setLook('halftone-dither');
    applyColorPreset('electric-blue');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between px-[clamp(1.125rem,3vw,2.5rem)] py-[clamp(1rem,2.4vh,1.75rem)]">
      {/* Top Navbar */}
      <header
        data-gsap="nav"
        className="flex w-full items-center justify-between gap-4"
      >
        <button
          type="button"
          onClick={() => useSceneStore.getState().resetDefaults()}
          className="pointer-events-auto inline-flex items-baseline gap-2 text-ink transition-opacity duration-150 hover:opacity-70"
          aria-label="Inkling — reset to default monochrome view"
        >
          <span className="font-serif text-[clamp(1.5rem,2vw,1.85rem)] leading-none tracking-tight">
            Inkling
          </span>
        </button>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-[clamp(1.25rem,2.2vw,2rem)] md:flex"
        >
          <button
            type="button"
            onClick={() => setLook('chrome')}
            className="pointer-events-auto font-sans text-xs font-medium tracking-wide text-ink/75 transition-colors duration-150 hover:text-ink"
          >
            Sculpture
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="pointer-events-auto font-sans text-xs font-medium tracking-wide text-ink/75 transition-colors duration-150 hover:text-ink"
          >
            Materials
          </button>
          <button
            type="button"
            onClick={handlePreviewHalftone}
            className="pointer-events-auto font-sans text-xs font-medium tracking-wide text-ink/75 transition-colors duration-150 hover:text-ink"
          >
            Halftone
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="pointer-events-auto font-sans text-xs font-medium tracking-wide text-ink/75 transition-colors duration-150 hover:text-ink"
          >
            Motion
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-canvas/75 px-4 py-1.5 font-sans text-xs font-medium text-ink backdrop-blur-md transition-colors duration-150 hover:bg-ink hover:text-canvas active:scale-[0.96]"
        >
          <span>Studio</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      </header>

      {/* Editorial Hero Block */}
      <section
        data-gsap="hero"
        className="mx-auto mt-[clamp(0.35rem,1.4vh,1.1rem)] flex w-full max-w-[min(92vw,64rem)] flex-col items-center text-center"
      >
        <h1 className="editorial-display text-[clamp(2.45rem,5.2vw,4.9rem)] text-ink">
          Every big idea starts as an inkling.
        </h1>
        <p className="mt-[clamp(0.6rem,1.4vh,0.9rem)] max-w-[30rem] text-balance font-sans text-[clamp(0.78rem,1.05vw,0.92rem)] leading-relaxed text-ink/75">
          A tactile WebGL2 study pairing fluid GLSL ink with sculpted surfaces you can
          reshape in real time.
        </p>

        <div className="mt-[clamp(0.9rem,2vh,1.35rem)] flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2 font-sans text-xs font-medium text-canvas transition-transform duration-150 ease-editorial active:scale-[0.96]"
          >
            <span>Customize surface</span>
          </button>
          <button
            type="button"
            onClick={handlePreviewHalftone}
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-canvas/80 px-4 py-2 font-sans text-xs font-medium text-ink backdrop-blur-md transition-colors duration-150 hover:border-ink/45 hover:bg-ink/5 active:scale-[0.96]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
            <span>Electric halftone</span>
          </button>
        </div>
      </section>

      {/* Open center stage for the interactive 3D head */}
      <div className="flex-1" />

      {/* Minimal corner editorial metadata */}
      <div
        data-gsap="corner"
        className="hidden w-full items-end justify-between pb-1 lg:flex"
      >
        <div className="max-w-[14.5rem] font-sans text-[11px] leading-relaxed text-ink/75">
          <p className="font-medium text-ink">inkling (noun)</p>
          <p>A slight knowledge or suspicion; the first quiet outline of a form.</p>
        </div>
        <div className="text-right">
          <p className="tabular-mono text-[11px] font-medium text-ink">{activeLookLabel}</p>
          <p className="font-sans text-[11px] text-ink/75">
            {touchEnabled ? 'Move cursor to swirl & ripple' : 'Surface touch paused'}
          </p>
        </div>
      </div>
    </div>
  );
}
