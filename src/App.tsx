import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { SceneCanvas } from './components/canvas/SceneCanvas';
import { BottomPills } from './components/ui/BottomPills';
import { EditorialOverlay } from './components/ui/EditorialOverlay';
import { SettingsSidebar } from './components/ui/SettingsSidebar';
import { useSceneStore } from './store/useSceneStore';

gsap.registerPlugin(useGSAP);

function hexToRgbTriplet(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '11 11 13';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '11 11 13';
  return `${r} ${g} ${b}`;
}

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

          const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
          tl.from('[data-gsap="nav"]', {
            y: -14,
            autoAlpha: 0,
            duration: 0.65,
            clearProps: 'transform',
          })
            .from(
              '[data-gsap="hero"]',
              {
                y: 22,
                autoAlpha: 0,
                duration: 0.85,
                clearProps: 'transform',
              },
              '-=0.4'
            )
            .from(
              '[data-gsap="pills"]',
              {
                y: 18,
                autoAlpha: 0,
                duration: 0.65,
                clearProps: 'transform',
              },
              '-=0.52'
            )
            .from(
              '[data-gsap="corner"]',
              {
                y: 10,
                autoAlpha: 0,
                duration: 0.55,
                clearProps: 'transform',
              },
              '-=0.45'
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
    <div ref={rootRef} className="relative h-svh w-screen overflow-hidden bg-canvas text-ink">
      <SceneCanvas />
      <EditorialOverlay />
      <BottomPills />
      <SettingsSidebar />
    </div>
  );
}
