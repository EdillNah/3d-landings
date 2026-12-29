import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { liquidFragmentShader, liquidVertexShader } from '../../shaders/liquid.glsl';
import { DEFAULT_COLORS, useSceneStore } from '../../store/useSceneStore';

interface LiquidBackgroundProps {
  shaderQuality: number;
  prefersReducedMotion: boolean;
}

const PLANE_Z = -3.8;

export function LiquidBackground({
  shaderQuality,
  prefersReducedMotion,
}: LiquidBackgroundProps) {
  const { camera, size } = useThree();
  const meshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);

  const targetBg = useMemo(() => new THREE.Color(DEFAULT_COLORS.background), []);
  const targetLiquid = useMemo(() => new THREE.Color(DEFAULT_COLORS.liquid), []);
  const targetAccent = useMemo(() => new THREE.Color(DEFAULT_COLORS.effectAccent), []);
  const dampedPointer = useRef(new THREE.Vector2(0, 0));
  const elapsedRef = useRef(0);

  const geometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 1, 1), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(1, 1) },
          uPointer: { value: new THREE.Vector2(0, 0) },
          uBgColor: { value: new THREE.Color(DEFAULT_COLORS.background) },
          uLiquidColor: { value: new THREE.Color(DEFAULT_COLORS.liquid) },
          uAccentColor: { value: new THREE.Color(DEFAULT_COLORS.effectAccent) },
          uQuality: { value: shaderQuality },
        },
        vertexShader: liquidVertexShader,
        fragmentShader: liquidFragmentShader,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      }),
    // Quality updates via effect below so material is never recompiled needlessly
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    material.uniforms.uQuality.value = shaderQuality;
  }, [material, shaderQuality]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const store = useSceneStore.getState();

    // Fit plane exactly to the perspective camera frustum at PLANE_Z and align to camera Y
    if (camera instanceof THREE.PerspectiveCamera) {
      const distance = Math.abs(camera.position.z - PLANE_Z);
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const planeHeight = 2 * Math.tan(vFov * 0.5) * distance;
      const planeWidth = planeHeight * (size.width / Math.max(size.height, 1));
      mesh.position.set(camera.position.x, camera.position.y * 0.5, PLANE_Z);
      mesh.scale.set(planeWidth * 1.18, planeHeight * 1.22, 1);
    }

    const motionScale = prefersReducedMotion ? 0.12 : Math.max(0.25, store.motion.speed);
    elapsedRef.current += delta * motionScale;

    dampedPointer.current.x = THREE.MathUtils.damp(
      dampedPointer.current.x,
      prefersReducedMotion ? 0 : state.pointer.x,
      3.5,
      delta
    );
    dampedPointer.current.y = THREE.MathUtils.damp(
      dampedPointer.current.y,
      prefersReducedMotion ? 0 : state.pointer.y,
      3.5,
      delta
    );

    const uniforms = material.uniforms;
    uniforms.uTime.value = elapsedRef.current;
    (uniforms.uResolution.value as THREE.Vector2).set(size.width, size.height);
    (uniforms.uPointer.value as THREE.Vector2).copy(dampedPointer.current);

    targetBg.set(store.colors.background);
    targetLiquid.set(store.colors.liquid);
    targetAccent.set(store.colors.effectAccent);

    const colorLerp = 1 - Math.exp(-delta * 6.5);
    (uniforms.uBgColor.value as THREE.Color).lerp(targetBg, colorLerp);
    (uniforms.uLiquidColor.value as THREE.Color).lerp(targetLiquid, colorLerp);
    (uniforms.uAccentColor.value as THREE.Color).lerp(targetAccent, colorLerp);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={[0, 0, PLANE_Z]}
      renderOrder={-10}
      frustumCulled={false}
    />
  );
}
