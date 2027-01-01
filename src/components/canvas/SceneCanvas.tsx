import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { useDeviceCapability } from '../../hooks/useDeviceCapability';
import { HeroHead3D } from './HeroHead3D';
import { LiquidBackground } from './LiquidBackground';

interface CanvasBoundaryProps {
  children: ReactNode;
}

interface CanvasBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<CanvasBoundaryProps, CanvasBoundaryState> {
  override state: CanvasBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    console.error('[SceneCanvas] WebGL rendering error:', error.message);
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 z-0 flex items-center justify-center bg-canvas text-ink"
          role="status"
          aria-live="polite"
        >
          <p className="font-sans text-sm opacity-70">
            Interactive 3D view is unavailable on this device.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

export function SceneCanvas() {
  const capability = useDeviceCapability();
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  const handleCreated = useCallback((state: { gl: THREE.WebGLRenderer }) => {
    const domElement = state.gl.domElement;

    const onLost = (event: Event): void => {
      event.preventDefault();
      setContextLost(true);
    };

    const onRestored = (): void => {
      setContextLost(false);
    };

    domElement.addEventListener('webglcontextlost', onLost, false);
    domElement.addEventListener('webglcontextrestored', onRestored, false);

    cleanupRef.current = () => {
      domElement.removeEventListener('webglcontextlost', onLost, false);
      domElement.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, []);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  return (
    <CanvasErrorBoundary>
      <div className="fixed inset-0 z-0 h-svh w-full overflow-hidden">
        {contextLost ? (
          <div
            className="flex h-full w-full items-center justify-center bg-canvas text-ink"
            role="status"
            aria-live="polite"
          >
            <p className="font-sans text-sm opacity-70">
              WebGL context paused. Restoring graphics session…
            </p>
          </div>
        ) : (
          <Canvas
            dpr={[1, capability.maxDpr]}
            camera={{ position: [0, 0.25, 4.9], fov: 35, near: 0.1, far: 30 }}
            gl={{
              antialias: true,
              alpha: false,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.08,
            }}
            onCreated={handleCreated}
            eventSource={typeof document !== 'undefined' ? document.body : undefined}
            eventPrefix="client"
          >
            <LiquidBackground
              shaderQuality={capability.shaderQuality}
              prefersReducedMotion={capability.prefersReducedMotion}
            />

            {/* Crisp studio key, fill & rim lighting to sculpt classical hair, brow, and nose contours */}
            <ambientLight intensity={0.34} />
            <directionalLight position={[4.2, 5.2, 4.2]} intensity={2.15} color="#fffcf7" />
            <directionalLight position={[-4.5, 2.2, 1.8]} intensity={0.85} color="#d8e3f8" />
            <directionalLight position={[0.4, 2.6, -4.5]} intensity={1.75} color="#ffffff" />

            {/* Full 360-degree bright studio dome + negative fill strips for luminous Chrome/Mercury */}
            <Environment resolution={256} frames={1}>
              <color attach="background" args={['#d8dae0']} />
              {/* Large overhead gallery skylight */}
              <Lightformer
                form="rect"
                intensity={2.4}
                position={[0, 6, 0]}
                rotation={[Math.PI * 0.5, 0, 0]}
                scale={[20, 20, 1]}
                color="#ffffff"
              />
              {/* Bright soft frontal wrap */}
              <Lightformer
                form="rect"
                intensity={1.55}
                position={[0, 1.2, 8]}
                rotation={[0, Math.PI, 0]}
                scale={[18, 11, 1]}
                color="#f7f6f2"
              />
              {/* High-contrast studio key strip (right) */}
              <Lightformer
                form="rect"
                intensity={3.6}
                position={[6.5, 1.0, 2.5]}
                rotation={[0, -Math.PI * 0.44, 0]}
                scale={[3.2, 12, 1]}
                color="#ffffff"
              />
              {/* Cool fill strip (left) */}
              <Lightformer
                form="rect"
                intensity={2.4}
                position={[-6.5, 0.8, 2.0]}
                rotation={[0, Math.PI * 0.44, 0]}
                scale={[4.5, 11, 1]}
                color="#e4ebf8"
              />
              {/* Sculptural negative-fill strips kept subtle for luminous liquid silver */}
              <Lightformer
                form="rect"
                intensity={0.22}
                position={[-3.2, 0.5, 6.8]}
                rotation={[0, Math.PI * 0.88, 0]}
                scale={[1.1, 8, 1]}
                color="#262830"
              />
              <Lightformer
                form="rect"
                intensity={0.25}
                position={[3.4, -0.2, 6.8]}
                rotation={[0, -Math.PI * 0.86, 0]}
                scale={[1.1, 7.5, 1]}
                color="#2d3038"
              />
              {/* Soft back rim & bright neutral floor bounce */}
              <Lightformer
                form="rect"
                intensity={2.2}
                position={[0, 2.2, -7.5]}
                rotation={[0, 0, 0]}
                scale={[14, 7, 1]}
                color="#f6f5f1"
              />
              <Lightformer
                form="rect"
                intensity={0.85}
                position={[0, -5.5, 0]}
                rotation={[-Math.PI * 0.5, 0, 0]}
                scale={[20, 20, 1]}
                color="#9ca0ab"
              />
            </Environment>

            <HeroHead3D
              prefersReducedMotion={capability.prefersReducedMotion}
              isCoarsePointer={capability.isCoarsePointer}
            />
          </Canvas>
        )}
      </div>
    </CanvasErrorBoundary>
  );
}
