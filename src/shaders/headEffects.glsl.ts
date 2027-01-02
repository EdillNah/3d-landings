import * as THREE from 'three';

export interface HeadEffectUniforms {
  uTime: { value: number };
  uLookMode: { value: number };
  uLiquidAmount: { value: number };
  uTouchPoint: { value: THREE.Vector3 };
  uTouchVelocity: { value: THREE.Vector3 };
  uTouchStrength: { value: number };
  uTouchRadius: { value: number };
  uTouchIntensity: { value: number };
  uBgColor: { value: THREE.Color };
  uInkColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
  uLiquidColor: { value: THREE.Color };
}

export const LOOK_MODE_INDEX: Record<string, number> = {
  chrome: 0,
  mercury: 1,
  'liquid-metal': 2,
  'halftone-dither': 3,
  'matte-noir': 4,
};

export function createHeadEffectUniforms(): HeadEffectUniforms {
  return {
    uTime: { value: 0 },
    uLookMode: { value: 0 },
    uLiquidAmount: { value: 0 },
    uTouchPoint: { value: new THREE.Vector3(0, 0.2, 0.6) },
    uTouchVelocity: { value: new THREE.Vector3(0, 0, 0) },
    uTouchStrength: { value: 0 },
    uTouchRadius: { value: 0.45 },
    uTouchIntensity: { value: 1 },
    uBgColor: { value: new THREE.Color('#F5F4F0') },
    uInkColor: { value: new THREE.Color('#0B0B0D') },
    uAccentColor: { value: new THREE.Color('#111111') },
    uLiquidColor: { value: new THREE.Color('#0B0B0D') },
  };
}

/**
 * Shared GLSL displacement engine with distinct tactile physics per material:
 *   0 = chrome       : sharp concentric mirror ripple waves
 *   1 = mercury      : viscous magnetic bulge skewed by pointer velocity trail
 *   2 = liquid-metal : turbulent organic noise wave surge
 *   3 = halftone     : subtle surface press supporting GPU particle dispersion
 *   4 = matte-noir   : rigid carved stone (spotlight handled in fragment shader)
 */
export const HEAD_DISPLACEMENT_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uLookMode;
  uniform float uLiquidAmount;
  uniform vec3 uTouchPoint;
  uniform vec3 uTouchVelocity;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;

  float headLiquidWave(vec3 p, float t) {
    float w1 = sin(p.x * 3.1 + t * 1.4) * cos(p.y * 2.6 - t * 1.1);
    float w2 = sin(p.y * 4.7 + p.z * 2.9 + t * 1.8) * 0.55;
    float w3 = cos(p.z * 4.1 - p.x * 3.5 + t * 1.25) * 0.45;
    return (w1 + w2 + w3) * 0.024;
  }

  vec3 computeDisplacedPoint(vec3 p, vec3 n) {
    float liquidDisp = headLiquidWave(p, uTime) * uLiquidAmount;

    float touchPower = uTouchStrength * uTouchIntensity;
    if (touchPower < 0.0008 && uLiquidAmount < 0.0008) {
      return p;
    }

    float dist = length(p - uTouchPoint);
    float radius = max(uTouchRadius, 0.08);
    float falloff = exp(-(dist * dist) / (radius * radius * 0.48));
    vec3 offset = n * liquidDisp;

    // 0: Chrome — sharp concentric mirror ripple
    if (uLookMode < 0.5) {
      float ring = sin(dist * 34.0 - uTime * 11.5) * exp(-dist * (2.9 / radius));
      float dimple = -0.028 * falloff;
      offset += n * (ring * 0.024 + dimple) * touchPower;
    }
    // 1: Mercury — viscous magnetic pull following pointer drag velocity
    else if (uLookMode < 1.5) {
      float pull = 0.092 * falloff;
      vec3 drag = clamp(uTouchVelocity, vec3(-0.35), vec3(0.35)) * falloff * 0.55;
      offset += (n * pull + drag) * touchPower;
    }
    // 2: Liquid Metal — energetic multi-frequency fluid turmoil surge
    else if (uLookMode < 2.5) {
      float surge = headLiquidWave(p * 2.35 + uTouchPoint * 1.2, uTime * 2.8) * 2.4;
      float ring = sin(dist * 22.0 - uTime * 9.0) * 0.036;
      offset += n * (surge + ring) * falloff * 1.65 * touchPower;
    }
    // 3: Halftone Dither — crisp subtle radial indentation pairing particle scatter
    else if (uLookMode < 3.5) {
      offset += n * (-0.022 * falloff) * touchPower;
    }
    // 4: Matte Noir — stone remains rigid; spotlight runs in fragment shader

    return p + offset;
  }

  vec3 computeDisplacedNormal(vec3 p, vec3 n) {
    // Matte noir stays rock-solid
    if (uLookMode > 3.5) {
      return n;
    }
    float activeAmt = uLiquidAmount + uTouchStrength * uTouchIntensity;
    if (activeAmt < 0.001) {
      return n;
    }

    vec3 helper = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tangent = normalize(cross(helper, n));
    vec3 bitangent = normalize(cross(n, tangent));

    float eps = 0.016;
    vec3 p0 = computeDisplacedPoint(p, n);
    vec3 pT = computeDisplacedPoint(p + tangent * eps, n);
    vec3 pB = computeDisplacedPoint(p + bitangent * eps, n);

    vec3 displacedN = normalize(cross(pT - p0, pB - p0));
    return dot(displacedN, n) < 0.0 ? -displacedN : displacedN;
  }
`;

export function patchMaterialWithHeadEffects(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  uniforms: HeadEffectUniforms,
  cacheKey: string,
  enableMatteSpotlight = false
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uLookMode = uniforms.uLookMode;
    shader.uniforms.uLiquidAmount = uniforms.uLiquidAmount;
    shader.uniforms.uTouchPoint = uniforms.uTouchPoint;
    shader.uniforms.uTouchVelocity = uniforms.uTouchVelocity;
    shader.uniforms.uTouchStrength = uniforms.uTouchStrength;
    shader.uniforms.uTouchRadius = uniforms.uTouchRadius;
    shader.uniforms.uTouchIntensity = uniforms.uTouchIntensity;
    shader.uniforms.uAccentColor = uniforms.uAccentColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vArcaLocalPos;\n${HEAD_DISPLACEMENT_GLSL}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `
        vec3 objectNormal = computeDisplacedNormal(position, normalize(normal));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        vArcaLocalPos = position;
        vec3 transformed = computeDisplacedPoint(position, normalize(normal));
        #ifdef USE_ALPHAHASH
          vPosition = vec3(position);
        #endif
        `
      );

    if (enableMatteSpotlight) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `
          #include <common>
          varying vec3 vArcaLocalPos;
          uniform float uTime;
          uniform vec3 uTouchPoint;
          uniform float uTouchStrength;
          uniform float uTouchRadius;
          uniform float uTouchIntensity;
          uniform vec3 uAccentColor;

          float arcaGrain(vec2 p) {
            return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
          }
          `
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
          #include <emissivemap_fragment>
          float spotDist = length(vArcaLocalPos - uTouchPoint);
          float spotRad = max(uTouchRadius * 1.15, 0.14);
          float spotCore = exp(-(spotDist * spotDist) / (spotRad * spotRad * 0.42));
          float spotRim = smoothstep(spotRad * 0.92, spotRad * 0.42, spotDist)
            - smoothstep(spotRad * 0.42, spotRad * 0.12, spotDist);
          float viewRim = pow(1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0), 2.4);
          float shimmer = 0.85 + 0.3 * arcaGrain(gl_FragCoord.xy + fract(uTime * 1.7) * 91.0);
          float spotPower = uTouchStrength * clamp(uTouchIntensity, 0.0, 2.0);
          vec3 rimTint = mix(vec3(0.95, 0.94, 0.91), uAccentColor, 0.32);
          totalEmissiveRadiance += rimTint * (spotCore * 0.32 + spotRim * viewRim * 1.05 + spotCore * viewRim * 0.6) * shimmer * spotPower;
          `
        );
    }
  };
  material.needsUpdate = true;
}

export const halftoneVertexShader = /* glsl */ `
  ${HEAD_DISPLACEMENT_GLSL}

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 baseNormal = normalize(normal);
    vec3 displaced = computeDisplacedPoint(position, baseNormal);
    vec3 displacedNormal = computeDisplacedNormal(position, baseNormal);

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPos.xyz;
    vLocalPos = position;
    vWorldNormal = normalize(mat3(modelMatrix) * displacedNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const halftoneFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTouchPoint;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;
  uniform vec3 uBgColor;
  uniform vec3 uInkColor;
  uniform vec3 uAccentColor;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  float bayer4x4(vec2 cell) {
    ivec2 ip = ivec2(mod(cell, 4.0));
    int index = ip.y * 4 + ip.x;
    if (index == 0) return 0.0 / 16.0;
    if (index == 1) return 8.0 / 16.0;
    if (index == 2) return 2.0 / 16.0;
    if (index == 3) return 10.0 / 16.0;
    if (index == 4) return 12.0 / 16.0;
    if (index == 5) return 4.0 / 16.0;
    if (index == 6) return 14.0 / 16.0;
    if (index == 7) return 6.0 / 16.0;
    if (index == 8) return 3.0 / 16.0;
    if (index == 9) return 11.0 / 16.0;
    if (index == 10) return 1.0 / 16.0;
    if (index == 11) return 9.0 / 16.0;
    if (index == 12) return 15.0 / 16.0;
    if (index == 13) return 7.0 / 16.0;
    if (index == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 keyDir = normalize(vec3(0.55, 0.72, 0.65));
    vec3 fillDir = normalize(vec3(-0.7, 0.25, 0.45));
    vec3 rimDir = normalize(vec3(-0.2, 0.45, -0.88));

    float key = max(dot(N, keyDir), 0.0);
    float fill = max(dot(N, fillDir), 0.0) * 0.28;
    float spec = pow(max(dot(reflect(-keyDir, N), V), 0.0), 28.0) * 0.62;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float rim = fresnel * (0.45 + max(dot(N, rimDir), 0.0) * 0.55);

    float luminance = clamp(0.1 + key * 0.72 + fill + spec + rim * 0.35, 0.0, 1.0);

    float touchDist = length(vLocalPos - uTouchPoint);
    float radius = max(uTouchRadius, 0.08);
    float touchMask = exp(-(touchDist * touchDist) / (radius * radius * 0.36)) * uTouchStrength * uTouchIntensity;
    float scatterBreak = smoothstep(0.0, radius * 0.55, touchDist);

    float angle = 0.78539816;
    mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
    vec2 dirFromTouch = normalize(vLocalPos.xy - uTouchPoint.xy + vec2(0.0001));
    vec2 warpedScreen = gl_FragCoord.xy + dirFromTouch * touchMask * 18.0;

    float cellSize = 6.0;
    vec2 rotatedGrid = rot * warpedScreen / cellSize;
    vec2 cellId = floor(rotatedGrid);
    vec2 cellUv = fract(rotatedGrid) - 0.5;

    // Right at the scatter epicenter, surface dots thin out as particles lift into the air
    float liftVoid = mix(1.0, scatterBreak * 0.85 + 0.15, clamp(uTouchStrength * uTouchIntensity, 0.0, 1.0));
    float inkDensity = clamp((1.0 - luminance) * liftVoid + touchMask * 0.18, 0.0, 1.0);
    float bayer = bayer4x4(cellId);
    float dotRadius = sqrt(clamp(inkDensity * 0.88 + (bayer - 0.5) * 0.22, 0.0, 0.92)) * 0.52;
    float distToDot = length(cellUv);
    float aa = max(fwidth(distToDot), 0.04);
    float dotMask = 1.0 - smoothstep(dotRadius - aa, dotRadius + aa, distToDot);

    vec3 dotColor = mix(uInkColor, uAccentColor, 0.58 + touchMask * 0.3);
    vec3 paperColor = mix(uBgColor, uInkColor, 0.04);

    float silhouette = smoothstep(0.68, 0.92, fresnel);
    vec3 finalColor = mix(paperColor, dotColor, max(dotMask, silhouette * 0.85));

    gl_FragColor = vec4(finalColor, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * GPU scatter particle layer (THREE.Points) active exclusively on halftone-dither.
 * Vertices lift radially + swirl with curl drift away from uTouchPoint on hover.
 */
export const halftoneParticlesVertexShader = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aNormal;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uActiveOpacity;
  uniform vec3 uTouchPoint;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;

  varying float vScatter;
  varying float vAlpha;

  void main() {
    float dist = length(position - uTouchPoint);
    float radius = max(uTouchRadius * 1.25, 0.14);
    float influence = exp(-(dist * dist) / (radius * radius * 0.45));
    float scatterAmt = influence * uTouchStrength * uTouchIntensity;

    // Radial dispersion outward + gentle organic curl drift in 3D space
    vec3 away = normalize(position - uTouchPoint + aNormal * 0.35 + vec3(0.0001));
    float phase = uTime * 2.6 + aSeed * 6.2831;
    vec3 curl = vec3(
      sin(phase + position.y * 4.2),
      cos(phase * 0.85 + position.x * 4.5),
      sin(phase * 1.15 + position.z * 3.8)
    );

    float ambientDrift = (0.008 + 0.01 * sin(uTime * 1.6 + aSeed * 12.0)) * uActiveOpacity;
    vec3 displaced = position
      + aNormal * ambientDrift
      + (away * (0.28 + aSeed * 0.42) + curl * 0.16) * scatterAmt;

    vScatter = clamp(scatterAmt * 1.4, 0.0, 1.0);
    vAlpha = uActiveOpacity * (0.22 + 0.78 * vScatter);

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    float baseSize = (1.6 + aSeed * 1.4 + vScatter * 4.2) * uPixelRatio;
    gl_PointSize = baseSize * (4.2 / max(-mvPosition.z, 0.8));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const halftoneParticlesFragmentShader = /* glsl */ `
  uniform vec3 uInkColor;
  uniform vec3 uAccentColor;

  varying float vScatter;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    float alpha = (1.0 - smoothstep(0.28, 0.5, d)) * vAlpha;
    vec3 color = mix(uInkColor, uAccentColor, 0.55 + vScatter * 0.45);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;
