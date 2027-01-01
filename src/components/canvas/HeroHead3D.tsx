import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  createHeadEffectUniforms,
  halftoneFragmentShader,
  halftoneVertexShader,
  patchMaterialWithHeadEffects,
} from '../../shaders/headEffects.glsl';
import { DEFAULT_COLORS, useSceneStore } from '../../store/useSceneStore';
import type { LookPreset } from '../../store/useSceneStore';
import { createProceduralHeadGeometry } from './proceduralHead';

const GLB_PATH = '/models/head.glb';
const DRACO_DECODER_PATH = '/draco/';
const TARGET_BUST_HEIGHT = 1.66;
const BASE_Y = -0.5;
const LIQUID_BASE_TINT = new THREE.Color('#c8cbd2');
const MERCURY_BASE_TINT = new THREE.Color('#747782');
const MATTE_SHEEN_BASE = new THREE.Color('#7b7d86');

// Serve Draco WASM decoder from public/draco/ (zero CDN dependency, zero CORS)
useGLTF.setDecoderPath(DRACO_DECODER_PATH);
if (__HAS_HEAD_GLB__) {
  useGLTF.preload(GLB_PATH, true);
}

interface HeroHead3DProps {
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
}

interface HeadMaterialsSet {
  chrome: THREE.MeshPhysicalMaterial;
  mercury: THREE.MeshPhysicalMaterial;
  'liquid-metal': THREE.MeshPhysicalMaterial;
  'halftone-dither': THREE.ShaderMaterial;
  'matte-noir': THREE.MeshPhysicalMaterial;
}

function createHeadMaterials(
  uniforms: ReturnType<typeof createHeadEffectUniforms>
): HeadMaterialsSet {
  const chrome = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f4f4f6'),
    metalness: 1.0,
    roughness: 0.06,
    envMapIntensity: 1.65,
    clearcoat: 0.35,
    clearcoatRoughness: 0.05,
  });
  patchMaterialWithHeadEffects(chrome, uniforms, 'head-pbr-chrome-v2');

  const mercury = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#666a75'),
    metalness: 1.0,
    roughness: 0.14,
    envMapIntensity: 1.95,
    clearcoat: 0.9,
    clearcoatRoughness: 0.04,
  });
  patchMaterialWithHeadEffects(mercury, uniforms, 'head-pbr-mercury-v2');

  const liquidMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c9ccd4'),
    metalness: 0.98,
    roughness: 0.11,
    envMapIntensity: 1.85,
    clearcoat: 0.95,
    clearcoatRoughness: 0.04,
  });
  patchMaterialWithHeadEffects(liquidMetal, uniforms, 'head-pbr-liquid-v2');

  const halftoneDither = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uLiquidAmount: uniforms.uLiquidAmount,
      uTouchPoint: uniforms.uTouchPoint,
      uTouchStrength: uniforms.uTouchStrength,
      uTouchRadius: uniforms.uTouchRadius,
      uTouchIntensity: uniforms.uTouchIntensity,
      uBgColor: uniforms.uBgColor,
      uInkColor: uniforms.uInkColor,
      uAccentColor: uniforms.uAccentColor,
    },
    vertexShader: halftoneVertexShader,
    fragmentShader: halftoneFragmentShader,
    toneMapped: false,
  });

  const matteNoir = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1a1a1f'),
    metalness: 0.1,
    roughness: 0.78,
    envMapIntensity: 0.55,
    sheen: 0.58,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#7b7d86'),
  });
  patchMaterialWithHeadEffects(matteNoir, uniforms, 'head-pbr-matte-v2');

  return {
    chrome,
    mercury,
    'liquid-metal': liquidMetal,
    'halftone-dither': halftoneDither,
    'matte-noir': matteNoir,
  };
}

function disposeMaterials(materials: HeadMaterialsSet): void {
  materials.chrome.dispose();
  materials.mercury.dispose();
  materials['liquid-metal'].dispose();
  materials['halftone-dither'].dispose();
  materials['matte-noir'].dispose();
}

function extractNormalizedGeometries(root: THREE.Object3D): THREE.BufferGeometry[] {
  root.updateWorldMatrix(true, true);

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.0001 ? TARGET_BUST_HEIGHT / size.y : 1;
  const offsetMatrix = new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z);
  const scaleMatrix = new THREE.Matrix4().makeScale(scale, scale, scale);
  const normMatrix = new THREE.Matrix4().multiplyMatrices(scaleMatrix, offsetMatrix);

  const collected: THREE.BufferGeometry[] = [];
  const tempMatrix = new THREE.Matrix4();

  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry instanceof THREE.BufferGeometry) {
      const cloned = child.geometry.clone();
      tempMatrix.multiplyMatrices(normMatrix, child.matrixWorld);
      cloned.applyMatrix4(tempMatrix);

      if (!cloned.getAttribute('normal')) {
        cloned.computeVertexNormals();
      }

      cloned.computeBoundingBox();
      cloned.computeBoundingSphere();
      collected.push(cloned);
    }
  });

  return collected;
}

interface HeadMeshProps {
  geometries: THREE.BufferGeometry[];
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
}

function InteractiveHeadMeshes({
  geometries,
  prefersReducedMotion,
  isCoarsePointer,
}: HeadMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const activeLookRef = useRef<LookPreset>(useSceneStore.getState().look);

  const uniforms = useMemo(() => createHeadEffectUniforms(), []);
  const materials = useMemo(() => createHeadMaterials(uniforms), [uniforms]);

  const hoveredRef = useRef(false);
  const touchTargetRef = useRef(new THREE.Vector3(0, 0.2, 0.55));
  const localHitScratch = useMemo(() => new THREE.Vector3(), []);
  const targetBg = useMemo(() => new THREE.Color(DEFAULT_COLORS.background), []);
  const targetInk = useMemo(() => new THREE.Color(DEFAULT_COLORS.ink), []);
  const targetAccent = useMemo(() => new THREE.Color(DEFAULT_COLORS.effectAccent), []);
  const targetLiquid = useMemo(() => new THREE.Color(DEFAULT_COLORS.liquid), []);
  const tintScratch = useMemo(() => new THREE.Color(), []);

  const elapsedRef = useRef(0);
  const turnAngleRef = useRef(0);
  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);

  useEffect(() => {
    return () => {
      disposeMaterials(materials);
    };
  }, [materials]);

  const updateTouchFromEvent = (event: ThreeEvent<PointerEvent>): void => {
    event.stopPropagation();
    hoveredRef.current = true;
    const group = groupRef.current;
    if (group) {
      localHitScratch.copy(event.point);
      group.worldToLocal(localHitScratch);
      touchTargetRef.current.copy(localHitScratch);
    }
  };

  const handlePointerOut = (): void => {
    hoveredRef.current = false;
  };

  useFrame((state, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    const delta = Math.min(rawDelta, 0.05);
    const store = useSceneStore.getState();
    const speed = prefersReducedMotion ? 0 : store.motion.speed;

    elapsedRef.current += delta * (prefersReducedMotion ? 0.15 : Math.max(0.25, speed));
    uniforms.uTime.value = elapsedRef.current;

    // Swap material across every mesh directly without React re-renders
    if (activeLookRef.current !== store.look) {
      activeLookRef.current = store.look;
      const nextMaterial = materials[store.look];
      for (let i = 0; i < meshRefs.current.length; i++) {
        const mesh = meshRefs.current[i];
        if (mesh) {
          mesh.material = nextMaterial;
        }
      }
    }

    const desiredLiquid = store.look === 'liquid-metal' ? 1.0 : 0.0;
    uniforms.uLiquidAmount.value = THREE.MathUtils.damp(
      uniforms.uLiquidAmount.value,
      desiredLiquid,
      5.0,
      delta
    );

    targetBg.set(store.colors.background);
    targetInk.set(store.colors.ink);
    targetAccent.set(store.colors.effectAccent);
    targetLiquid.set(store.colors.liquid);
    const colorLerp = 1 - Math.exp(-delta * 7.5);

    uniforms.uBgColor.value.lerp(targetBg, colorLerp);
    uniforms.uInkColor.value.lerp(targetInk, colorLerp);
    uniforms.uAccentColor.value.lerp(targetAccent, colorLerp);
    uniforms.uLiquidColor.value.lerp(targetLiquid, colorLerp);

    tintScratch.copy(targetAccent).lerp(LIQUID_BASE_TINT, 0.68);
    materials['liquid-metal'].color.lerp(tintScratch, colorLerp);
    tintScratch.copy(targetAccent).lerp(MERCURY_BASE_TINT, 0.72);
    materials.mercury.color.lerp(tintScratch, colorLerp);
    tintScratch.copy(targetAccent).lerp(MATTE_SHEEN_BASE, 0.45);
    materials['matte-noir'].sheenColor.lerp(tintScratch, colorLerp);

    // Update tactile cursor ripple uniforms in local sculpture space
    const touchActive = store.touch.enabled && hoveredRef.current;
    uniforms.uTouchStrength.value = THREE.MathUtils.damp(
      uniforms.uTouchStrength.value,
      touchActive ? 1.0 : 0.0,
      touchActive ? 9.0 : 4.2,
      delta
    );
    uniforms.uTouchIntensity.value = THREE.MathUtils.damp(
      uniforms.uTouchIntensity.value,
      store.touch.intensity,
      8.0,
      delta
    );
    uniforms.uTouchRadius.value = THREE.MathUtils.damp(
      uniforms.uTouchRadius.value,
      store.touch.radius,
      8.0,
      delta
    );
    uniforms.uTouchPoint.value.lerp(touchTargetRef.current, 1 - Math.exp(-delta * 14.0));

    // Independent motion toggles driven strictly through refs
    if (store.motion.turn && !prefersReducedMotion) {
      turnAngleRef.current += delta * 0.34 * speed;
    }

    const followEnabled = store.motion.followPointer && !isCoarsePointer && !prefersReducedMotion;
    const targetYaw = followEnabled ? state.pointer.x * 0.36 : 0;
    const targetPitch = followEnabled ? -state.pointer.y * 0.18 : 0;
    lookYawRef.current = THREE.MathUtils.damp(lookYawRef.current, targetYaw, 4.2, delta);
    lookPitchRef.current = THREE.MathUtils.damp(lookPitchRef.current, targetPitch, 4.2, delta);

    const floatOffset =
      store.motion.float && !prefersReducedMotion
        ? Math.sin(elapsedRef.current * 1.15) * 0.055
        : 0;

    const pulseScale =
      store.motion.pulse && !prefersReducedMotion
        ? 1 + Math.sin(elapsedRef.current * 2.05) * 0.025
        : 1;

    group.position.y = THREE.MathUtils.damp(group.position.y, BASE_Y + floatOffset, 5.0, delta);
    group.rotation.y = turnAngleRef.current + lookYawRef.current;
    group.rotation.x = lookPitchRef.current;
    group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, pulseScale, 6.0, delta));
  });

  return (
    <group ref={groupRef} position={[0, BASE_Y, 0.2]}>
      {geometries.map((geometry, idx) => (
        <mesh
          key={idx}
          ref={(node) => {
            meshRefs.current[idx] = node;
          }}
          geometry={geometry}
          material={materials[activeLookRef.current]}
          onPointerOver={updateTouchFromEvent}
          onPointerMove={updateTouchFromEvent}
          onPointerOut={handlePointerOut}
        />
      ))}
    </group>
  );
}

function ProceduralHead({ prefersReducedMotion, isCoarsePointer }: HeroHead3DProps) {
  const geometries = useMemo(() => [createProceduralHeadGeometry()], []);

  useEffect(() => {
    return () => {
      for (let i = 0; i < geometries.length; i++) {
        geometries[i].dispose();
      }
    };
  }, [geometries]);

  return (
    <InteractiveHeadMeshes
      geometries={geometries}
      prefersReducedMotion={prefersReducedMotion}
      isCoarsePointer={isCoarsePointer}
    />
  );
}

function GlbHead({ prefersReducedMotion, isCoarsePointer }: HeroHead3DProps) {
  const gltf = useGLTF(GLB_PATH, true);

  const geometries = useMemo(() => {
    const normalized = extractNormalizedGeometries(gltf.scene);
    return normalized.length > 0 ? normalized : [createProceduralHeadGeometry()];
  }, [gltf]);

  useEffect(() => {
    return () => {
      for (let i = 0; i < geometries.length; i++) {
        geometries[i].dispose();
      }
    };
  }, [geometries]);

  return (
    <InteractiveHeadMeshes
      geometries={geometries}
      prefersReducedMotion={prefersReducedMotion}
      isCoarsePointer={isCoarsePointer}
    />
  );
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(error: Error): void {
    console.info(
      '[HeroHead3D] Failed to load public/models/head.glb; falling back to procedural sculptural bust.',
      error.message
    );
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function HeroHead3D({ prefersReducedMotion, isCoarsePointer }: HeroHead3DProps) {
  const [hasGlb] = useState(() => __HAS_HEAD_GLB__);

  useEffect(() => {
    if (!hasGlb) {
      console.info(
        '[HeroHead3D] No public/models/head.glb present; rendering procedural sculptural bust.'
      );
    }
  }, [hasGlb]);

  if (!hasGlb) {
    return (
      <ProceduralHead
        prefersReducedMotion={prefersReducedMotion}
        isCoarsePointer={isCoarsePointer}
      />
    );
  }

  // Disable procedural fallback while head.glb loads cleanly; only trigger on error
  return (
    <ModelErrorBoundary
      fallback={
        <ProceduralHead
          prefersReducedMotion={prefersReducedMotion}
          isCoarsePointer={isCoarsePointer}
        />
      }
    >
      <Suspense fallback={null}>
        <GlbHead
          prefersReducedMotion={prefersReducedMotion}
          isCoarsePointer={isCoarsePointer}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
}
