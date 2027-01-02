import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { LOOK_PRESETS, useSceneStore } from '../../store/useSceneStore';

gsap.registerPlugin(useGSAP);

/**
 * z-10 Giant editorial headline positioned physically behind the transparent
 * WebGL2 sculpture (z-20) to create a bold depth sandwich.
 *
 * When Studio Mode opens (sidebarOpen === true), GSAP smoothly translates and
 * scales the headline into a left-aligned editorial column beside the bust,
 * revealing the Indo-English tagline and active material description.
 */
export function HeroTitleLayer() {
  const sidebarOpen = useSceneStore((state) => state.sidebarOpen);
  const look = useSceneStore((state) => state.look);
  const activePreset = LOOK_PRESETS.find((item) => item.id === look) ?? LOOK_PRESETS[0];

  const layerRef = useRef<HTMLDivElement>(null);
  const titleWrapRef = useRef<HTMLDivElement>(null);
  const metaRef = useRef<HTMLDivElement>(null);
  const subtitleCenterRef = useRef<HTMLParagraphElement>(null);
  const isFirstRender = useRef(true);

  useGSAP(
    () => {
      const wrap = titleWrapRef.current;
      const meta = metaRef.current;
      const centerSub = subtitleCenterRef.current;
      if (!wrap) return;

      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: '(min-width: 768px)',
          isMobile: '(max-width: 767px)',
          reduceMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const isDesktop = Boolean(context.conditions?.isDesktop);
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          const vw = window.innerWidth;
          const padLeft = Math.max(20, Math.min(40, vw * 0.03));

          // Measure intrinsic unscaled headline box cleanly
          const blockWidth = wrap.offsetWidth || 640;
          const centeredX = (vw - blockWidth) * 0.5;
          const studioScale = Math.min(0.36, Math.max(0.24, 300 / blockWidth));

          const targetX = sidebarOpen && isDesktop ? padLeft : centeredX;
          const targetY = sidebarOpen && isDesktop ? -28 : -10;
          const targetScale = sidebarOpen && isDesktop ? studioScale : 1;
          const targetOpacity = sidebarOpen && !isDesktop ? 0.16 : 1;

          const duration = isFirstRender.current || reduceMotion ? 0 : 0.82;
          isFirstRender.current = false;

          gsap.set(wrap, { transformOrigin: 'left center' });

          gsap.to(wrap, {
            x: targetX,
            y: targetY,
            scale: targetScale,
            autoAlpha: targetOpacity,
            duration,
            ease: 'power3.inOut',
            overwrite: true,
          });

          if (centerSub) {
            gsap.to(centerSub, {
              autoAlpha: sidebarOpen ? 0 : 1,
              y: sidebarOpen ? -8 : 0,
              duration: reduceMotion ? 0 : 0.35,
              ease: 'power2.out',
              overwrite: true,
            });
          }

          if (meta) {
            gsap.to(meta, {
              autoAlpha: sidebarOpen && isDesktop ? 1 : 0,
              y: sidebarOpen && isDesktop ? 0 : 14,
              duration: reduceMotion ? 0 : sidebarOpen ? 0.55 : 0.25,
              delay: reduceMotion ? 0 : sidebarOpen ? 0.24 : 0,
              ease: 'power3.out',
              overwrite: true,
            });
          }
        },
        layerRef
      );

      return () => {
        mm.revert();
      };
    },
    { scope: layerRef, dependencies: [sidebarOpen] }
  );

  return (
    <div
      ref={layerRef}
      data-testid="hero-title-layer"
      data-studio={sidebarOpen ? 'open' : 'closed'}
      className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
    >
      {/* Centered-to-left-column animated headline */}
      <div
        ref={titleWrapRef}
        data-gsap="hero"
        className="absolute left-0 top-1/2 w-max max-w-[96vw] -translate-y-1/2 select-none"
      >
        <h1 className="editorial-display text-center font-serif text-[clamp(3.2rem,12.8vw,11.8rem)] leading-[0.88] tracking-[-0.01em] text-ink md:text-left">
          <span className="block">Bentuk&nbsp;&nbsp;&nbsp;Ide.</span>
          <span className="block opacity-90">In&nbsp;&nbsp;Motion</span>
        </h1>
      </div>

      {/* Subtle default tagline positioned clearly above the bust crown */}
      <p
        ref={subtitleCenterRef}
        className="absolute left-1/2 top-[clamp(3.35rem,5.8vh,4.1rem)] w-[min(90vw,36rem)] -translate-x-1/2 text-balance text-center font-sans text-[12px] leading-relaxed text-ink/80 sm:text-[13px]"
      >
        Eksplorasi patung 3D real-time dengan shader WebGL2 &amp; sentuhan interaktif.
      </p>

      {/* Studio Mode left-aligned editorial description */}
      <div
        ref={metaRef}
        data-testid="studio-left-meta"
        className="absolute left-[clamp(1.25rem,3vw,2.5rem)] top-[calc(50%+3.4rem)] hidden max-w-[290px] flex-col gap-3 md:flex lg:max-w-[320px]"
        style={{ opacity: 0, visibility: 'hidden' }}
      >
        <p className="font-sans text-[13px] leading-relaxed text-ink/80">
          Eksplorasi patung 3D real-time dengan shader WebGL2 &amp; sentuhan interaktif.
        </p>

        <div className="border-t border-ink/15 pt-3">
          <p className="tabular-mono text-[11px] font-medium text-ink">
            {activePreset.label} — {activePreset.hoverEffect}
          </p>
          <p className="mt-1 font-sans text-xs leading-relaxed text-ink/70">
            {activePreset.description}
          </p>
        </div>
      </div>
    </div>
  );
}
