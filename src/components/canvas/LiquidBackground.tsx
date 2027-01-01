import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  fluidDyeFragmentShader,
  fluidSeedFragmentShader,
  fluidVelocityFragmentShader,
  fullscreenVertexShader,
  liquidCompositeFragmentShader,
  liquidFragmentShader,
  liquidVertexShader,
} from '../../shaders/liquid.glsl';
import { DEFAULT_COLORS, useSceneStore } from '../../store/useSceneStore';

interface LiquidBackgroundProps {
  shaderQuality: number;
  prefersReducedMotion: boolean;
}

const PLANE_Z = -3.8;

interface PingPongTargets {
  read: THREE.WebGLRenderTarget;
  write: THREE.WebGLRenderTarget;
  swap: () => void;
  dispose: () => void;
}

function createPingPongTargets(
  width: number,
  height: number,
  type: THREE.TextureDataType
): PingPongTargets {
  const options: THREE.RenderTargetOptions = {
    type,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  };

  let read = new THREE.WebGLRenderTarget(width, height, options);
  let write = new THREE.WebGLRenderTarget(width, height, options);

  return {
    get read() {
      return read;
    },
    get write() {
      return write;
    },
    swap() {
      const tmp = read;
      read = write;
      write = tmp;
    },
    dispose() {
      read.dispose();
      write.dispose();
    },
  };
}

function supportsHalfFloatRenderTarget(gl: THREE.WebGLRenderer): boolean {
  if (!gl.capabilities.isWebGL2) return false;
  const ctx = gl.getContext();
  return Boolean(
    ctx.getExtension('EXT_color_buffer_float') ||
      ctx.getExtension('EXT_color_buffer_half_float')
  );
}

export function LiquidBackground({
  shaderQuality,
  prefersReducedMotion,
}: LiquidBackgroundProps) {
  const { camera, size, gl } = useThree();
  const meshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);

  const canSimulate = useMemo(() => supportsHalfFloatRenderTarget(gl), [gl]);

  const targetBg = useMemo(() => new THREE.Color(DEFAULT_COLORS.background), []);
  const targetLiquid = useMemo(() => new THREE.Color(DEFAULT_COLORS.liquid), []);
  const targetAccent = useMemo(() => new THREE.Color(DEFAULT_COLORS.effectAccent), []);

  const prevPointer = useRef(new THREE.Vector2(0.5, 0.5));
  const pointerUv = useRef(new THREE.Vector2(0.5, 0.5));
  const pointerDelta = useRef(new THREE.Vector2(0, 0));
  const pointerActiveRef = useRef(0);
  const pointerMovedOnce = useRef(false);
  const elapsedRef = useRef(0);

  const simCamera = useMemo(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), []);
  const simScene = useMemo(() => new THREE.Scene(), []);
  const simQuadGeom = useMemo(() => new THREE.PlaneGeometry(2, 2), []);
  const planeGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1, 1, 1), []);

  const simResources = useMemo(() => {
    if (!canSimulate) return null;

    const isLow = shaderQuality < 0.8;
    const velW = isLow ? 96 : 160;
    const velH = isLow ? 96 : 96;
    const dyeW = isLow ? 192 : 320;
    const dyeH = isLow ? 192 : 192;

    const velTargets = createPingPongTargets(velW, velH, THREE.HalfFloatType);
    const dyeTargets = createPingPongTargets(dyeW, dyeH, THREE.HalfFloatType);

    const velMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: fluidVelocityFragmentShader,
      uniforms: {
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / velW, 1 / velH) },
        uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uPointerDelta: { value: new THREE.Vector2(0, 0) },
        uPointerActive: { value: 0 },
        uAspect: { value: 1.6 },
        uTime: { value: 0 },
        uDt: { value: 0.016 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const seedMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: fluidSeedFragmentShader,
      uniforms: {
        uAspect: { value: 1.6 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const dyeMat = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertexShader,
      fragmentShader: fluidDyeFragmentShader,
      uniforms: {
        uDye: { value: null },
        uVelocity: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / dyeW, 1 / dyeH) },
        uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uPointerSpeed: { value: 0 },
        uPointerActive: { value: 0 },
        uAspect: { value: 1.6 },
        uTime: { value: 0 },
        uDt: { value: 0.016 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const simMesh = new THREE.Mesh(simQuadGeom, velMat);
    simScene.add(simMesh);

    return {
      velTargets,
      dyeTargets,
      velMat,
      seedMat,
      dyeMat,
      simMesh,
      dyeTexel: new THREE.Vector2(1 / dyeW, 1 / dyeH),
    };
  }, [canSimulate, shaderQuality, simQuadGeom, simScene]);

  const displayMaterial = useMemo(() => {
    if (simResources) {
      return new THREE.ShaderMaterial({
        uniforms: {
          uDye: { value: simResources.dyeTargets.read.texture },
          uTexelSize: { value: simResources.dyeTexel },
          uResolution: { value: new THREE.Vector2(1, 1) },
          uTime: { value: 0 },
          uBgColor: { value: new THREE.Color(DEFAULT_COLORS.background) },
          uLiquidColor: { value: new THREE.Color(DEFAULT_COLORS.liquid) },
          uAccentColor: { value: new THREE.Color(DEFAULT_COLORS.effectAccent) },
        },
        vertexShader: liquidVertexShader,
        fragmentShader: liquidCompositeFragmentShader,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
      });
    }

    return new THREE.ShaderMaterial({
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
    });
  }, [shaderQuality, simResources]);

  // Seed & pre-warm the fluid simulation once on mount so frame 1 is immediately swirling ink
  useEffect(() => {
    if (!simResources) return;

    const prevTarget = gl.getRenderTarget();
    const aspect = size.width / Math.max(size.height, 1);

    simResources.seedMat.uniforms.uAspect.value = aspect;
    simResources.simMesh.material = simResources.seedMat;
    gl.setRenderTarget(simResources.dyeTargets.read);
    gl.render(simScene, simCamera);
    gl.setRenderTarget(simResources.dyeTargets.write);
    gl.render(simScene, simCamera);

    // Pre-warm 8 gentle ambient advection steps so plumes form organic tendrils right away
    for (let i = 0; i < 8; i++) {
      const t = i * 0.06;
      simResources.velMat.uniforms.uVelocity.value = simResources.velTargets.read.texture;
      simResources.velMat.uniforms.uAspect.value = aspect;
      simResources.velMat.uniforms.uTime.value = t;
      simResources.velMat.uniforms.uDt.value = 0.045;
      simResources.velMat.uniforms.uPointerActive.value = 0;
      simResources.simMesh.material = simResources.velMat;
      gl.setRenderTarget(simResources.velTargets.write);
      gl.render(simScene, simCamera);
      simResources.velTargets.swap();

      simResources.dyeMat.uniforms.uDye.value = simResources.dyeTargets.read.texture;
      simResources.dyeMat.uniforms.uVelocity.value = simResources.velTargets.read.texture;
      simResources.dyeMat.uniforms.uAspect.value = aspect;
      simResources.dyeMat.uniforms.uTime.value = t;
      simResources.dyeMat.uniforms.uDt.value = 0.045;
      simResources.dyeMat.uniforms.uPointerActive.value = 0;
      simResources.simMesh.material = simResources.dyeMat;
      gl.setRenderTarget(simResources.dyeTargets.write);
      gl.render(simScene, simCamera);
      simResources.dyeTargets.swap();
    }

    gl.setRenderTarget(prevTarget);
    elapsedRef.current = 8 * 0.06;
    // Only seed on mount or when simResources re-initializes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, simCamera, simResources, simScene]);

  // Strict GPU disposal for every manually allocated geometry, material, and render target
  useEffect(() => {
    return () => {
      planeGeometry.dispose();
      displayMaterial.dispose();
    };
  }, [displayMaterial, planeGeometry]);

  useEffect(() => {
    return () => {
      if (simResources) {
        simScene.remove(simResources.simMesh);
        simResources.velTargets.dispose();
        simResources.dyeTargets.dispose();
        simResources.velMat.dispose();
        simResources.seedMat.dispose();
        simResources.dyeMat.dispose();
      }
    };
  }, [simResources, simScene]);

  useEffect(() => {
    return () => {
      simQuadGeom.dispose();
    };
  }, [simQuadGeom]);

  useFrame((state, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const store = useSceneStore.getState();
    const aspect = size.width / Math.max(size.height, 1);

    // Fit display quad strictly to the camera frustum at PLANE_Z
    if (camera instanceof THREE.PerspectiveCamera) {
      const distance = Math.abs(camera.position.z - PLANE_Z);
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const planeHeight = 2 * Math.tan(vFov * 0.5) * distance;
      const planeWidth = planeHeight * aspect;
      mesh.position.set(camera.position.x, camera.position.y * 0.5, PLANE_Z);
      mesh.scale.set(planeWidth * 1.18, planeHeight * 1.22, 1);
    }

    const motionScale = prefersReducedMotion ? 0.14 : Math.max(0.25, store.motion.speed);
    const simDt = delta * motionScale;
    elapsedRef.current += simDt;

    // Convert normalized device pointer [-1..1] to UV [0..1]
    const nextU = state.pointer.x * 0.5 + 0.5;
    const nextV = state.pointer.y * 0.5 + 0.5;

    if (!pointerMovedOnce.current) {
      prevPointer.current.set(nextU, nextV);
      pointerMovedOnce.current = true;
    }

    const dx = nextU - prevPointer.current.x;
    const dy = nextV - prevPointer.current.y;
    const moveMag = Math.hypot(dx, dy);

    prevPointer.current.set(nextU, nextV);
    pointerUv.current.set(nextU, nextV);
    pointerDelta.current.set(dx, dy);

    const activeTarget =
      !prefersReducedMotion && (moveMag > 0.0005 || Math.abs(state.pointer.x) > 0.001) ? 1 : 0;
    pointerActiveRef.current = THREE.MathUtils.damp(
      pointerActiveRef.current,
      activeTarget,
      moveMag > 0.001 ? 14 : 3.5,
      delta
    );

    if (simResources) {
      const prevTarget = gl.getRenderTarget();

      // 1. Velocity pass (curl noise + vortices + pointer momentum)
      simResources.velMat.uniforms.uVelocity.value = simResources.velTargets.read.texture;
      simResources.velMat.uniforms.uPointer.value.copy(pointerUv.current);
      simResources.velMat.uniforms.uPointerDelta.value.copy(pointerDelta.current);
      simResources.velMat.uniforms.uPointerActive.value = pointerActiveRef.current;
      simResources.velMat.uniforms.uAspect.value = aspect;
      simResources.velMat.uniforms.uTime.value = elapsedRef.current;
      simResources.velMat.uniforms.uDt.value = simDt;
      simResources.simMesh.material = simResources.velMat;
      gl.setRenderTarget(simResources.velTargets.write);
      gl.render(simScene, simCamera);
      simResources.velTargets.swap();

      // 2. Dye advection pass (watercolor diffusion + emitters + cursor ink bloom)
      simResources.dyeMat.uniforms.uDye.value = simResources.dyeTargets.read.texture;
      simResources.dyeMat.uniforms.uVelocity.value = simResources.velTargets.read.texture;
      simResources.dyeMat.uniforms.uPointer.value.copy(pointerUv.current);
      simResources.dyeMat.uniforms.uPointerSpeed.value = moveMag;
      simResources.dyeMat.uniforms.uPointerActive.value = pointerActiveRef.current;
      simResources.dyeMat.uniforms.uAspect.value = aspect;
      simResources.dyeMat.uniforms.uTime.value = elapsedRef.current;
      simResources.dyeMat.uniforms.uDt.value = simDt;
      simResources.simMesh.material = simResources.dyeMat;
      gl.setRenderTarget(simResources.dyeTargets.write);
      gl.render(simScene, simCamera);
      simResources.dyeTargets.swap();

      gl.setRenderTarget(prevTarget);
      displayMaterial.uniforms.uDye.value = simResources.dyeTargets.read.texture;
    } else {
      (displayMaterial.uniforms.uPointer.value as THREE.Vector2).copy(state.pointer);
    }

    const uniforms = displayMaterial.uniforms;
    uniforms.uTime.value = elapsedRef.current;
    (uniforms.uResolution.value as THREE.Vector2).set(size.width, size.height);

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
      geometry={planeGeometry}
      material={displayMaterial}
      position={[0, 0, PLANE_Z]}
      renderOrder={-10}
      frustumCulled={false}
    />
  );
}
