import { SlidersHorizontal } from 'lucide-react';
import { LOOK_PRESETS, useSceneStore } from '../../store/useSceneStore';

export function BottomPills() {
  const look = useSceneStore((state) => state.look);
  const sidebarOpen = useSceneStore((state) => state.sidebarOpen);
  const setLook = useSceneStore((state) => state.setLook);
  const toggleSidebar = useSceneStore((state) => state.toggleSidebar);

  return (
    <div className="fixed bottom-4 left-1/2 z-30 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 sm:bottom-6">
      <div
        data-gsap="pills"
        role="toolbar"
        aria-label="Material presets and inspector toggle"
        className="frosted-panel flex items-center gap-0.5 rounded-full border p-1 shadow-[0_10px_32px_rgba(0,0,0,0.08)] sm:gap-1 sm:p-1.5"
      >
        {LOOK_PRESETS.map((item) => {
          const isActive = look === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setLook(item.id)}
              aria-pressed={isActive}
              className={`rounded-full px-2.5 py-1.5 font-sans text-[11px] font-medium whitespace-nowrap transition-colors duration-150 sm:px-3.5 sm:text-xs ${
                isActive
                  ? 'bg-ink text-canvas shadow-sm'
                  : 'text-ink/75 hover:bg-ink/10 hover:text-ink'
              }`}
            >
              {item.shortLabel === 'Dither' ? 'Halftone' : item.shortLabel === 'Noir' ? 'Matte' : item.shortLabel}
            </button>
          );
        })}

        <span
          className="mx-0.5 h-5 w-px bg-ink/15 sm:mx-1"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={toggleSidebar}
          aria-expanded={sidebarOpen}
          aria-controls="settings-sidebar"
          aria-label="Toggle studio settings sidebar"
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-sans text-[11px] font-semibold whitespace-nowrap transition-colors duration-150 sm:px-3.5 sm:text-xs ${
            sidebarOpen
              ? 'bg-ink text-canvas'
              : 'bg-ink/10 text-ink hover:bg-ink hover:text-canvas'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </div>
  );
}
