import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { SceneCanvas } from './components/canvas/SceneCanvas';
import { BottomPills } from './components/ui/BottomPills';
import { EditorialOverlay } from './components/ui/EditorialOverlay';
import { FluidBackdrop2D } from './components/ui/FluidBackdrop2D';
import { HalftoneReticle } from './components/ui/HalftoneReticle';
import { HeroTitleLayer } from './components/ui/HeroTitleLayer';
import { SettingsSidebar } from './components/ui/SettingsSidebar';
import { hexToRgbTriplet } from './lib/color';
import { useSceneStore } from './store/useSceneStore';

gsap.registerPlugin(useGSAP);

export default function App() {
  const colors = useSceneStore((state) => state.colors);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--color-bg', colors.background);
    root.style.setProperty('--color-ink', colors.ink);
    root.style.setProperty('--color-liquid', colors.liquid);
    root.style.setProperty('--color-accent', colors.effectAccent);
    root.style.setProperty('--color-bg-rgb', hexToRgbTriplet(colors.background));
    root.style.setProperty('--color-ink-rgb', hexToRgbTriplet(colors.ink));
    root.style.setProperty('--color-liquid-rgb', hexToRgbTriplet(colors.liquid));
    root.style.setProperty('--color-accent-rgb', hexToRgbTriplet(colors.effectAccent));
  }, [colors]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
          fullMotion: '(prefers-reduced-motion: no-preference)',
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          if (reduceMotion) {
            gsap.set(
              ['[data-gsap="nav"]', '[data-gsap="corner"]', '[data-gsap="pills"]'],
              { autoAlpha: 1, y: 0 }
            );
            return;
          }

          const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          tl.from('[data-gsap="nav"]', {
            y: -8,
            autoAlpha: 0,
            duration: 0.4,
            clearProps: 'transform',
          })
            .from(
              '[data-gsap="pills"]',
              {
                y: 12,
                autoAlpha: 0,
                duration: 0.4,
                clearProps: 'transform',
              },
              '-=0.28'
            )
            .from(
              '[data-gsap="corner"]',
              {
                y: 8,
                autoAlpha: 0,
                duration: 0.35,
                clearProps: 'transform',
              },
              '-=0.28'
            );
        },
        rootRef
      );

      return () => {
        mm.revert();
      };
    },
    { scope: rootRef }
  );

  return (
    <div ref={rootRef} className="relative h-svh w-full overflow-hidden bg-canvas text-ink">
      {/* z-0: Featherweight 2D fluid ink backdrop */}
      <FluidBackdrop2D />
      {/* z-10: Giant editorial headline physically behind the sculpture */}
      <HeroTitleLayer />
      {/* z-20: Single transparent WebGL2 canvas (classical bust + GPU scatter particles) */}
      <SceneCanvas />
      {/* z-30: Navbar, metadata, floating pills & halftone tracking reticle */}
      <EditorialOverlay />
      <HalftoneReticle />
      <BottomPills />
      {/* z-50: Collapsible right-side inspector drawer */}
      <SettingsSidebar />
    </div>
  );
}
