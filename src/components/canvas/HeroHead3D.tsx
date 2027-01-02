import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  createHeadEffectUniforms,
  halftoneFragmentShader,
  halftoneParticlesFragmentShader,
  halftoneParticlesVertexShader,
  halftoneVertexShader,
  LOOK_MODE_INDEX,
  patchMaterialWithHeadEffects,
} from '../../shaders/headEffects.glsl';
import { DEFAULT_COLORS, touchTelemetry, useSceneStore } from '../../store/useSceneStore';
import type { LookPreset } from '../../store/useSceneStore';
import { createProceduralHeadGeometry } from './proceduralHead';

const GLB_PATH = '/models/head.glb';
const DRACO_DECODER_PATH = '/draco/';
// Heroic full-scale centerpiece (~75-80% viewport height) cutting cleanly across giant z-10 headline
const TARGET_BUST_HEIGHT = 2.18;
const BASE_Y = -0.26;
const STUDIO_Y = -0.24;
const STUDIO_SCALE = 0.88;

const LIQUID_BASE_TINT = new THREE.Color('#c8cbd2');
const MERCURY_BASE_TINT = new THREE.Color('#747782');
const MATTE_SHEEN_BASE = new THREE.Color('#7b7d86');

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
    roughness: 0.055,
    envMapIntensity: 1.7,
    clearcoat: 0.4,
    clearcoatRoughness: 0.04,
  });
  patchMaterialWithHeadEffects(chrome, uniforms, 'arca-pbr-chrome-v3');

  const mercury = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#666a75'),
    metalness: 1.0,
    roughness: 0.13,
    envMapIntensity: 1.95,
    clearcoat: 0.92,
    clearcoatRoughness: 0.04,
  });
  patchMaterialWithHeadEffects(mercury, uniforms, 'arca-pbr-mercury-v3');

  const liquidMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c9ccd4'),
    metalness: 0.98,
    roughness: 0.11,
    envMapIntensity: 1.85,
    clearcoat: 0.95,
    clearcoatRoughness: 0.04,
  });
  patchMaterialWithHeadEffects(liquidMetal, uniforms, 'arca-pbr-liquid-v3');

  const halftoneDither = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uLookMode: uniforms.uLookMode,
      uLiquidAmount: uniforms.uLiquidAmount,
      uTouchPoint: uniforms.uTouchPoint,
      uTouchVelocity: uniforms.uTouchVelocity,
      uTouchStrength: uniforms.uTouchStrength,
      uTouchRadius: uniforms.uTouchRadius,
      uTouchIntensity: uniforms.uTouchIntensity,
      uBgColor: uniforms.uBgColor,
      uInkColor: uniforms.uInkColor,
      uAccentColor: uniforms.uAccentColor,
    },
    vertexShader: halftoneVertexShader,
    fragmentShader: halftoneFragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false,
  });

  const matteNoir = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#18181d'),
    metalness: 0.08,
    roughness: 0.82,
    envMapIntensity: 0.46,
    sheen: 0.55,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color('#7b7d86'),
  });
  patchMaterialWithHeadEffects(matteNoir, uniforms, 'arca-pbr-matte-v3', true);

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

/**
 * Uniformly subsamples sculpture vertices into a single lightweight BufferGeometry
 * for the GPU halftone scatter particle layer (1 draw call, 60 FPS).
 */
function buildScatterParticlesGeometry(
  geometries: THREE.BufferGeometry[],
  maxParticles: number
): THREE.BufferGeometry {
  let totalVerts = 0;
  for (let i = 0; i < geometries.length; i++) {
    const pos = geometries[i].getAttribute('position');
    if (pos) totalVerts += pos.count;
  }

  const stride = Math.max(1, Math.floor(totalVerts / maxParticles));
  const outPos: number[] = [];
  const outNorm: number[] = [];
  const outSeed: number[] = [];

  let cursor = 0;
  for (let g = 0; g < geometries.length; g++) {
    const geom = geometries[g];
    const pos = geom.getAttribute('position');
    const norm = geom.getAttribute('normal');
    if (!pos) continue;

    for (let i = 0; i < pos.count; i++) {
      if (cursor % stride === 0) {
        outPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        if (norm) {
          outNorm.push(norm.getX(i), norm.getY(i), norm.getZ(i));
        } else {
          outNorm.push(0, 0, 1);
        }
        // Deterministic pseudo-random seed in [0, 1)
        const s = Math.sin(cursor * 12.9898 + 78.233) * 43758.5453;
        outSeed.push(s - Math.floor(s));
      }
      cursor += 1;
    }
  }

  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  particleGeometry.setAttribute('aNormal', new THREE.Float32BufferAttribute(outNorm, 3));
  particleGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(outSeed, 1));
  particleGeometry.computeBoundingSphere();
  return particleGeometry;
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
  const { gl, size, camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const activeLookRef = useRef<LookPreset>(useSceneStore.getState().look);

  const uniforms = useMemo(() => createHeadEffectUniforms(), []);
  const materials = useMemo(() => createHeadMaterials(uniforms), [uniforms]);

  const particleGeometry = useMemo(
    () => buildScatterParticlesGeometry(geometries, isCoarsePointer ? 3400 : 8500),
    [geometries, isCoarsePointer]
  );

  const trailVelocityUniform = useMemo(() => ({ value: new THREE.Vector3(0.4, 0.05, 0) }), []);
  const gatherStrengthUniform = useMemo(() => ({ value: 0 }), []);

  const particleMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: uniforms.uTime,
          uPixelRatio: { value: gl.getPixelRatio() },
          uActiveOpacity: { value: 0 },
          uTouchPoint: uniforms.uTouchPoint,
          uTouchVelocity: uniforms.uTouchVelocity,
          uTrailVelocity: trailVelocityUniform,
          uTrailLag: { value: 0.0 },
          uTouchStrength: gatherStrengthUniform,
          uTouchRadius: uniforms.uTouchRadius,
          uTouchIntensity: uniforms.uTouchIntensity,
          uInkColor: uniforms.uInkColor,
          uAccentColor: uniforms.uAccentColor,
        },
        vertexShader: halftoneParticlesVertexShader,
        fragmentShader: halftoneParticlesFragmentShader,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [gl, uniforms, trailVelocityUniform, gatherStrengthUniform]
  );

  const particleTrailMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: uniforms.uTime,
          uPixelRatio: { value: gl.getPixelRatio() },
          uActiveOpacity: { value: 0 },
          uTouchPoint: uniforms.uTouchPoint,
          uTouchVelocity: uniforms.uTouchVelocity,
          uTrailVelocity: trailVelocityUniform,
          uTrailLag: { value: 1.0 },
          uTouchStrength: gatherStrengthUniform,
          uTouchRadius: uniforms.uTouchRadius,
          uTouchIntensity: uniforms.uTouchIntensity,
          uInkColor: uniforms.uInkColor,
          uAccentColor: uniforms.uAccentColor,
        },
        vertexShader: halftoneParticlesVertexShader,
        fragmentShader: halftoneParticlesFragmentShader,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [gl, uniforms, trailVelocityUniform, gatherStrengthUniform]
  );

  const hoveredRef = useRef(false);
  const touchTargetRef = useRef(new THREE.Vector3(0, 0.2, 0.55));
  const prevTouchRef = useRef(new THREE.Vector3(0, 0.2, 0.55));
  const rawVelocityScratch = useMemo(() => new THREE.Vector3(), []);
  const localHitScratch = useMemo(() => new THREE.Vector3(), []);
  const screenHitScratch = useMemo(() => new THREE.Vector2(), []);
  const worldProjScratch = useMemo(() => new THREE.Vector3(), []);

  const targetBg = useMemo(() => new THREE.Color(DEFAULT_COLORS.background), []);
  const targetInk = useMemo(() => new THREE.Color(DEFAULT_COLORS.ink), []);
  const targetAccent = useMemo(() => new THREE.Color(DEFAULT_COLORS.effectAccent), []);
  const targetLiquid = useMemo(() => new THREE.Color(DEFAULT_COLORS.liquid), []);
  const tintScratch = useMemo(() => new THREE.Color(), []);

  const elapsedRef = useRef(0);
  const turnAngleRef = useRef(0);
  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);
  const studioScaleRef = useRef(1);

  useEffect(() => {
    return () => {
      disposeMaterials(materials);
      particleGeometry.dispose();
      particleMaterial.dispose();
      particleTrailMaterial.dispose();
      touchTelemetry.active = false;
    };
  }, [materials, particleGeometry, particleMaterial, particleTrailMaterial]);

  const updateTouchFromEvent = (event: ThreeEvent<PointerEvent>): void => {
    event.stopPropagation();
    hoveredRef.current = true;
    const group = groupRef.current;
    if (group) {
      localHitScratch.copy(event.point);
      group.worldToLocal(localHitScratch);
      touchTargetRef.current.copy(localHitScratch);
      screenHitScratch.set(event.nativeEvent.clientX, event.nativeEvent.clientY);
    }
  };

  const handlePointerOut = (): void => {
    hoveredRef.current = false;
    touchTelemetry.active = false;
  };

  useFrame((state, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    const delta = Math.min(rawDelta, 0.05);
    const store = useSceneStore.getState();
    const speed = prefersReducedMotion ? 0 : store.motion.speed;

    elapsedRef.current += delta * (prefersReducedMotion ? 0.15 : Math.max(0.25, speed));
    uniforms.uTime.value = elapsedRef.current;
    const dpr = gl.getPixelRatio();
    particleMaterial.uniforms.uPixelRatio.value = dpr;
    particleTrailMaterial.uniforms.uPixelRatio.value = dpr;

    // Update active material & shader mode index without React re-renders
    if (activeLookRef.current !== store.look) {
      activeLookRef.current = store.look;
      const nextMaterial = materials[store.look];
      for (let i = 0; i < meshRefs.current.length; i++) {
        const mesh = meshRefs.current[i];
        if (mesh) mesh.material = nextMaterial;
      }
    }
    uniforms.uLookMode.value = LOOK_MODE_INDEX[store.look] ?? 0;

    // Fade GPU scatter particles & trailing ribbon echo smoothly in only for halftone-dither
    const desiredParticleOpacity = store.look === 'halftone-dither' ? 1 : 0;
    const nextOpacity = THREE.MathUtils.damp(
      particleMaterial.uniforms.uActiveOpacity.value,
      desiredParticleOpacity,
      7.0,
      delta
    );
    particleMaterial.uniforms.uActiveOpacity.value = nextOpacity;
    particleTrailMaterial.uniforms.uActiveOpacity.value = nextOpacity;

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

    // Tactile touch point + viscous drag velocity + slower-decaying trail ribbon (GATHER)
    const touchActive = store.touch.enabled && hoveredRef.current;
    uniforms.uTouchStrength.value = THREE.MathUtils.damp(
      uniforms.uTouchStrength.value,
      touchActive ? 1.0 : 0.0,
      touchActive ? 9.5 : 4.0,
      delta
    );
    // Slower release decay in halftone-dither so particles linger & re-coalesce like Gather
    gatherStrengthUniform.value = THREE.MathUtils.damp(
      gatherStrengthUniform.value,
      touchActive ? 1.0 : 0.0,
      touchActive ? 10.5 : 2.1,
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

    prevTouchRef.current.copy(uniforms.uTouchPoint.value);
    uniforms.uTouchPoint.value.lerp(touchTargetRef.current, 1 - Math.exp(-delta * 14.0));
    rawVelocityScratch
      .copy(uniforms.uTouchPoint.value)
      .sub(prevTouchRef.current)
      .divideScalar(Math.max(delta, 0.008))
      .multiplyScalar(0.18);
    uniforms.uTouchVelocity.value.lerp(rawVelocityScratch, 1 - Math.exp(-delta * 8.0));
    // Trail velocity retains swipe direction smoothly so ribbons stream before settling
    trailVelocityUniform.value.lerp(
      rawVelocityScratch,
      1 - Math.exp(-delta * (touchActive && rawVelocityScratch.lengthSq() > 0.002 ? 4.8 : 1.6))
    );

    // Feed non-reactive tracking reticle telemetry when hovering in halftone-dither mode
    if (touchActive && store.look === 'halftone-dither') {
      worldProjScratch.copy(uniforms.uTouchPoint.value);
      group.localToWorld(worldProjScratch);
      worldProjScratch.project(camera);
      touchTelemetry.active = true;
      touchTelemetry.screenX = (worldProjScratch.x * 0.5 + 0.5) * size.width;
      touchTelemetry.screenY = (-worldProjScratch.y * 0.5 + 0.5) * size.height;
      touchTelemetry.localX = uniforms.uTouchPoint.value.x;
      touchTelemetry.localY = uniforms.uTouchPoint.value.y;
      touchTelemetry.localZ = uniforms.uTouchPoint.value.z;
    } else {
      touchTelemetry.active = false;
    }

    // Studio Mode framing: smoothly balance sculpture between left text column & right sidebar
    const isDesktopStudio = store.sidebarOpen && size.width >= 768;
    const isNarrowMobile = size.width < 640;
    const targetX = isDesktopStudio ? 0.04 : 0;
    const targetBaseY = isDesktopStudio ? STUDIO_Y : isNarrowMobile ? -0.3 : BASE_Y;
    const targetStudioScale = isDesktopStudio ? STUDIO_SCALE : isNarrowMobile ? 0.8 : 1;

    studioScaleRef.current = THREE.MathUtils.damp(
      studioScaleRef.current,
      targetStudioScale,
      prefersReducedMotion ? 30 : 4.5,
      delta
    );

    // Independent motion toggles driven strictly through refs
    if (store.motion.turn && !prefersReducedMotion) {
      turnAngleRef.current += delta * 0.32 * speed;
    }

    const followEnabled = store.motion.followPointer && !isCoarsePointer && !prefersReducedMotion;
    const targetYaw = followEnabled ? state.pointer.x * 0.34 : 0;
    const targetPitch = followEnabled ? -state.pointer.y * 0.16 : 0;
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

    group.position.x = THREE.MathUtils.damp(
      group.position.x,
      targetX,
      prefersReducedMotion ? 30 : 4.5,
      delta
    );
    group.position.y = THREE.MathUtils.damp(
      group.position.y,
      targetBaseY + floatOffset,
      prefersReducedMotion ? 30 : 4.5,
      delta
    );
    group.rotation.y = turnAngleRef.current + lookYawRef.current;
    group.rotation.x = lookPitchRef.current;
    group.scale.setScalar(
      THREE.MathUtils.damp(group.scale.x, studioScaleRef.current * pulseScale, 6.0, delta)
    );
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

      {/* GPU halftone scatter particle layer + lagging wind-ribbon echo layer */}
      <points
        geometry={particleGeometry}
        material={particleMaterial}
        frustumCulled={false}
      />
      <points
        geometry={particleGeometry}
        material={particleTrailMaterial}
        frustumCulled={false}
      />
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
