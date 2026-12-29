import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { RotateCcw, X } from 'lucide-react';
import {
  COLOR_PRESETS,
  LOOK_PRESETS,
  useSceneStore,
} from '../../store/useSceneStore';
import type { LookPreset, MotionToggleKey } from '../../store/useSceneStore';

gsap.registerPlugin(useGSAP);

const LOOK_SWATCHES: Record<LookPreset, string> = {
  chrome: 'linear-gradient(135deg, #ffffff 0%, #c8ccd4 48%, #40444f 100%)',
  mercury: 'linear-gradient(135deg, #d7dae2 0%, #555a66 52%, #191a20 100%)',
  'liquid-metal': 'linear-gradient(135deg, #eef0f5 0%, #7d8594 45%, #2b2f38 100%)',
  'halftone-dither':
    'radial-gradient(circle, currentColor 1.25px, transparent 1.35px) 0 0 / 5px 5px',
  'matte-noir': 'linear-gradient(135deg, #323238 0%, #151518 65%, #08080a 100%)',
};

interface MotionItem {
  key: MotionToggleKey;
  label: string;
  hint: string;
}

const MOTION_ITEMS: readonly MotionItem[] = [
  { key: 'turn', label: 'Turn', hint: 'Gentle Y-axis rotation' },
  { key: 'float', label: 'Float', hint: 'Vertical buoyancy drift' },
  { key: 'pulse', label: 'Pulse', hint: 'Subtle breathing scale' },
  { key: 'followPointer', label: 'Follow Pointer', hint: 'Track cursor gaze' },
] as const;

interface ToggleSwitchProps {
  checked: boolean;
  label: string;
  hint?: string;
  onToggle: (next: boolean) => void;
}

function ToggleSwitch({ checked, label, hint, onToggle }: ToggleSwitchProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="font-sans text-xs font-medium text-ink">{label}</p>
        {hint ? <p className="font-sans text-[11px] text-ink/65">{hint}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? 'border-ink bg-ink'
            : 'border-ink/30 bg-ink/15 hover:bg-ink/20'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ease-editorial ${
            checked
              ? 'translate-x-[18px] bg-canvas'
              : 'translate-x-[2px] bg-ink/80'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsSidebar() {
  const sidebarOpen = useSceneStore((state) => state.sidebarOpen);
  const look = useSceneStore((state) => state.look);
  const colorPreset = useSceneStore((state) => state.colorPreset);
  const colors = useSceneStore((state) => state.colors);
  const motion = useSceneStore((state) => state.motion);
  const touch = useSceneStore((state) => state.touch);

  const setSidebarOpen = useSceneStore((state) => state.setSidebarOpen);
  const setLook = useSceneStore((state) => state.setLook);
  const applyColorPreset = useSceneStore((state) => state.applyColorPreset);
  const setColor = useSceneStore((state) => state.setColor);
  const setMotionToggle = useSceneStore((state) => state.setMotionToggle);
  const setMotionSpeed = useSceneStore((state) => state.setMotionSpeed);
  const setTouchEnabled = useSceneStore((state) => state.setTouchEnabled);
  const setTouchIntensity = useSceneStore((state) => state.setTouchIntensity);
  const resetDefaults = useSceneStore((state) => state.resetDefaults);

  const panelRef = useRef<HTMLElement>(null);
  const backdropRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const hasMountedRef = useRef(false);

  // Move focus inside once visible, and restore focus to trigger on close (better-accessibility)
  useEffect(() => {
    if (!hasMountedRef.current) return;
    if (sidebarOpen) {
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const frame = requestAnimationFrame(() => {
        closeButtonRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    } else if (returnFocusRef.current) {
      returnFocusRef.current.focus({ preventScroll: true });
      returnFocusRef.current = null;
    }
    return undefined;
  }, [sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen, setSidebarOpen]);

  useGSAP(
    () => {
      const panel = panelRef.current;
      const backdrop = backdropRef.current;
      if (!panel) return;

      if (!hasMountedRef.current) {
        hasMountedRef.current = true;
        gsap.set(panel, { xPercent: sidebarOpen ? 0 : 104, autoAlpha: sidebarOpen ? 1 : 0 });
        if (backdrop) {
          gsap.set(backdrop, { autoAlpha: sidebarOpen ? 1 : 0 });
        }
        return;
      }

      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
          fullMotion: '(prefers-reduced-motion: no-preference)',
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          // transitions-polish open/close asymmetry: panel open 400ms / close 350ms, both smooth-out
          const duration = reduceMotion ? 0.01 : sidebarOpen ? 0.4 : 0.35;
          const backdropDuration = reduceMotion ? 0.01 : sidebarOpen ? 0.25 : 0.15;

          gsap.to(panel, {
            xPercent: sidebarOpen ? 0 : 104,
            autoAlpha: sidebarOpen ? 1 : 0,
            duration,
            ease: 'power3.out',
            overwrite: true,
          });

          if (backdrop) {
            gsap.to(backdrop, {
              autoAlpha: sidebarOpen ? 1 : 0,
              duration: backdropDuration,
              ease: 'power2.out',
              overwrite: true,
            });
          }
        }
      );

      return () => {
        mm.revert();
      };
    },
    { dependencies: [sidebarOpen] }
  );

  return (
    <>
      {/* Tap-to-close dim backdrop on narrow mobile viewports */}
      <button
        ref={backdropRef}
        type="button"
        aria-label="Close settings sidebar"
        tabIndex={sidebarOpen ? 0 : -1}
        inert={!sidebarOpen}
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] md:hidden ${
          sidebarOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      />

      <aside
        ref={panelRef}
        id="settings-sidebar"
        role="complementary"
        aria-label="Scene inspector settings"
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
        className={`frosted-sidebar fixed bottom-3 right-3 top-3 z-50 flex w-[min(320px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border shadow-[0_18px_56px_rgba(0,0,0,0.16)] ${
          sidebarOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-sans text-xs font-semibold tracking-tight text-ink">
              Inspector
            </h2>
            <p className="font-sans text-[11px] text-ink/65">
              Live WebGL2 material &amp; shader controls
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close inspector"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink/75 transition-colors duration-150 hover:bg-ink hover:text-canvas"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body inside locked viewport */}
        <div className="inspector-scroll flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-4">
          {/* 1. Look / Material */}
          <section aria-labelledby="section-look">
            <h3
              id="section-look"
              className="mb-2.5 font-sans text-[11px] font-semibold text-ink/60"
            >
              Look &amp; Material
            </h3>
            <div className="grid grid-cols-1 gap-1.5">
              {LOOK_PRESETS.map((preset) => {
                const active = look === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setLook(preset.id)}
                    aria-pressed={active}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-ink bg-ink text-canvas'
                        : 'border-ink/10 bg-ink/[0.03] text-ink hover:border-ink/30'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-current/20"
                        style={{ background: LOOK_SWATCHES[preset.id] }}
                        aria-hidden="true"
                      />
                      <span className="font-sans text-xs font-medium">{preset.label}</span>
                    </span>
                    <span className="tabular-mono text-[10px] opacity-65">
                      {active ? 'Active' : preset.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Color Theme & Custom Pickers */}
          <section aria-labelledby="section-colors" className="border-t border-ink/10 pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <h3
                id="section-colors"
                className="font-sans text-[11px] font-semibold text-ink/60"
              >
                Color Theme
              </h3>
              <span className="tabular-mono text-[10px] text-ink/65">{colorPreset}</span>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-1.5">
              {COLOR_PRESETS.map((preset) => {
                const active = colorPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyColorPreset(preset.id)}
                    aria-pressed={active}
                    className={`flex flex-col items-start gap-2 rounded-xl border p-2 transition-colors ${
                      active
                        ? 'border-ink bg-ink/[0.08]'
                        : 'border-ink/10 hover:border-ink/30'
                    }`}
                  >
                    <span className="flex -space-x-1" aria-hidden="true">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-ink/15"
                        style={{ backgroundColor: preset.colors.background }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-ink/15"
                        style={{ backgroundColor: preset.colors.liquid }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-ink/15"
                        style={{ backgroundColor: preset.colors.effectAccent }}
                      />
                    </span>
                    <span className="font-sans text-[10px] font-medium leading-tight text-ink">
                      {preset.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {(
                [
                  { key: 'background', label: 'Background' },
                  { key: 'liquid', label: 'Liquid' },
                  { key: 'effectAccent', label: 'Effect Accent' },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center justify-between gap-2"
                >
                  <span className="font-sans text-xs text-ink/85">{label}</span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-mono text-[11px] uppercase text-ink/55">
                      {colors[key]}
                    </span>
                    <input
                      type="color"
                      aria-label={`${label} color`}
                      value={colors[key]}
                      onChange={(event) => setColor(key, event.target.value)}
                      className="editorial-color-input"
                    />
                  </span>
                </label>
              ))}
            </div>
          </section>

          {/* 3. Motion Controls */}
          <section aria-labelledby="section-motion" className="border-t border-ink/10 pt-5">
            <h3
              id="section-motion"
              className="mb-2 font-sans text-[11px] font-semibold text-ink/60"
            >
              Motion
            </h3>

            <div className="divide-y divide-ink/[0.06]">
              {MOTION_ITEMS.map((item) => (
                <ToggleSwitch
                  key={item.key}
                  label={item.label}
                  hint={item.hint}
                  checked={motion[item.key]}
                  onToggle={(next) => setMotionToggle(item.key, next)}
                />
              ))}
            </div>

            <div className="mt-3 pt-2">
              <div className="flex items-center justify-between">
                <label htmlFor="motion-speed" className="font-sans text-xs font-medium text-ink">
                  Speed
                </label>
                <span className="tabular-mono text-[11px] text-ink/65">
                  {motion.speed.toFixed(1)}x
                </span>
              </div>
              <input
                id="motion-speed"
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={motion.speed}
                onChange={(event) => setMotionSpeed(parseFloat(event.target.value))}
                className="editorial-range mt-1"
              />
            </div>
          </section>

          {/* 4. Touch / Hover Effect */}
          <section aria-labelledby="section-touch" className="border-t border-ink/10 pt-5">
            <h3
              id="section-touch"
              className="mb-2 font-sans text-[11px] font-semibold text-ink/60"
            >
              Touch / Hover Effect
            </h3>

            <ToggleSwitch
              label="Enable Touch"
              hint="Ripple & dither disturbance on hover"
              checked={touch.enabled}
              onToggle={setTouchEnabled}
            />

            <div className="mt-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="touch-intensity"
                  className="font-sans text-xs font-medium text-ink"
                >
                  Intensity
                </label>
                <span className="tabular-mono text-[11px] text-ink/65">
                  {touch.intensity.toFixed(2)}
                </span>
              </div>
              <input
                id="touch-intensity"
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={touch.intensity}
                disabled={!touch.enabled}
                onChange={(event) => setTouchIntensity(parseFloat(event.target.value))}
                className="editorial-range mt-1 disabled:opacity-40"
              />
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-ink/10 px-5 py-3.5">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-ink/20 bg-transparent px-4 py-2 font-sans text-xs font-medium text-ink transition-colors duration-150 hover:bg-ink hover:text-canvas active:scale-[0.96]"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Reset to default</span>
          </button>
        </div>
      </aside>
    </>
  );
}
