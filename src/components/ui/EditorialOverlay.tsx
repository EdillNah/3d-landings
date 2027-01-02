import { ArrowUpRight, X } from 'lucide-react';
import { LOOK_PRESETS, useSceneStore } from '../../store/useSceneStore';

/**
 * z-30 minimal top navigation bar and subtle bottom editorial metadata.
 * Container uses pointer-events-none so pointer hover passes cleanly to the
 * transparent WebGL2 sculpture at z-20.
 */
export function EditorialOverlay() {
  const look = useSceneStore((state) => state.look);
  const touchEnabled = useSceneStore((state) => state.touch.enabled);
  const sidebarOpen = useSceneStore((state) => state.sidebarOpen);
  const setLook = useSceneStore((state) => state.setLook);
  const setSidebarOpen = useSceneStore((state) => state.setSidebarOpen);
  const toggleSidebar = useSceneStore((state) => state.toggleSidebar);
  const applyColorPreset = useSceneStore((state) => state.applyColorPreset);

  const activePreset = LOOK_PRESETS.find((item) => item.id === look) ?? LOOK_PRESETS[0];

  const handlePreviewHalftone = (): void => {
    setLook('halftone-dither');
    applyColorPreset('electric-blue');
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between px-[clamp(1.125rem,3vw,2.5rem)] py-[clamp(1rem,2.4vh,1.75rem)]">
      {/* Top Navbar */}
      <header
        data-gsap="nav"
        className="flex w-full items-center justify-between gap-4"
      >
        <button
          type="button"
          onClick={() => {
            useSceneStore.getState().resetDefaults();
            setSidebarOpen(false);
          }}
          className="pointer-events-auto inline-flex items-baseline text-ink transition-opacity duration-150 hover:opacity-70"
          aria-label="Arca. — reset to default view"
        >
          <span className="font-serif text-[clamp(1.6rem,2.2vw,1.95rem)] leading-none tracking-tight">
            Arca.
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
          onClick={toggleSidebar}
          aria-expanded={sidebarOpen}
          aria-controls="settings-sidebar"
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 font-sans text-xs font-medium backdrop-blur-md transition-colors duration-150 active:scale-[0.96] ${
            sidebarOpen
              ? 'border-ink bg-ink text-canvas'
              : 'border-ink/20 bg-canvas/75 text-ink hover:bg-ink hover:text-canvas'
          }`}
        >
          <span>{sidebarOpen ? 'Close Studio' : 'Studio'}</span>
          {sidebarOpen ? (
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
        </button>
      </header>

      <div className="flex-1" />

      {/* Minimal corner editorial metadata (fades cleanly in Studio Mode) */}
      <div
        data-gsap="corner"
        className={`hidden w-full items-end justify-between pb-1 transition-opacity duration-300 lg:flex ${
          sidebarOpen ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="max-w-[15rem] font-sans text-[11px] leading-relaxed text-ink/75">
          <p className="font-medium text-ink">Arca. — arca (noun)</p>
          <p>Wujud awal sebuah gagasan; ruang dialog antara pahatan klasik dan cahaya digital.</p>
        </div>
        <div className="text-right">
          <p className="tabular-mono text-[11px] font-medium text-ink">
            {activePreset.label}
          </p>
          <p className="font-sans text-[11px] text-ink/75">
            {touchEnabled
              ? `Hover: ${activePreset.hoverEffect}`
              : 'Surface touch paused'}
          </p>
        </div>
      </div>
    </div>
  );
}
