import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { SceneCanvas } from './components/canvas/SceneCanvas';
import { BottomPills } from './components/ui/BottomPills';
import { EditorialOverlay } from './components/ui/EditorialOverlay';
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
              ['[data-gsap="nav"]', '[data-gsap="hero"]', '[data-gsap="corner"]', '[data-gsap="pills"]'],
              { autoAlpha: 1, y: 0 }
            );
            return;
          }

          // transitions-polish cadence: compact distances (8-12px) & quick smooth-out settles
          const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          tl.from('[data-gsap="nav"]', {
            y: -8,
            autoAlpha: 0,
            duration: 0.4,
            clearProps: 'transform',
          })
            .from(
              '[data-gsap="hero"]',
              {
                y: 12,
                autoAlpha: 0,
                duration: 0.5,
                clearProps: 'transform',
              },
              '-=0.32'
            )
            .from(
              '[data-gsap="pills"]',
              {
                y: 12,
                autoAlpha: 0,
                duration: 0.4,
                clearProps: 'transform',
              },
              '-=0.38'
            )
            .from(
              '[data-gsap="corner"]',
              {
                y: 8,
                autoAlpha: 0,
                duration: 0.35,
                clearProps: 'transform',
              },
              '-=0.3'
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
      <SceneCanvas />
      <EditorialOverlay />
      <BottomPills />
      <SettingsSidebar />
    </div>
  );
}
