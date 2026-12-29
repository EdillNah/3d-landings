import * as THREE from 'three';

export interface HeadEffectUniforms {
  uTime: { value: number };
  uLiquidAmount: { value: number };
  uTouchPoint: { value: THREE.Vector3 };
  uTouchStrength: { value: number };
  uTouchRadius: { value: number };
  uTouchIntensity: { value: number };
  uBgColor: { value: THREE.Color };
  uInkColor: { value: THREE.Color };
  uAccentColor: { value: THREE.Color };
  uLiquidColor: { value: THREE.Color };
}

export function createHeadEffectUniforms(): HeadEffectUniforms {
  return {
    uTime: { value: 0 },
    uLiquidAmount: { value: 0 },
    uTouchPoint: { value: new THREE.Vector3(0, 0.2, 0.7) },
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
 * Shared GLSL displacement function used by both patched PBR materials
 * (chrome, mercury, liquid-metal, matte-noir) and the custom halftone shader.
 */
export const HEAD_DISPLACEMENT_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uLiquidAmount;
  uniform vec3 uTouchPoint;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;

  float headLiquidWave(vec3 p, float t) {
    float w1 = sin(p.x * 3.1 + t * 1.4) * cos(p.y * 2.6 - t * 1.1);
    float w2 = sin(p.y * 4.7 + p.z * 2.9 + t * 1.8) * 0.55;
    float w3 = cos(p.z * 4.1 - p.x * 3.5 + t * 1.25) * 0.45;
    return (w1 + w2 + w3) * 0.022;
  }

  float headTouchDisplacement(vec3 p) {
    float dist = length(p - uTouchPoint);
    float radius = max(uTouchRadius, 0.08);
    float falloff = exp(-(dist * dist) / (radius * radius * 0.52));
    // Tactile inward magnetic dimple surrounded by concentric ripple rings
    float dent = -0.055 * falloff;
    float ripple = sin(dist * 24.0 - uTime * 8.5) * 0.026 * exp(-dist * (2.6 / radius));
    return (dent + ripple) * uTouchStrength * uTouchIntensity;
  }

  vec3 computeDisplacedPoint(vec3 p, vec3 n) {
    float liquidDisp = headLiquidWave(p, uTime) * uLiquidAmount;
    float touchDisp = headTouchDisplacement(p);
    return p + n * (liquidDisp + touchDisp);
  }

  vec3 computeDisplacedNormal(vec3 p, vec3 n) {
    float activeAmt = uLiquidAmount + uTouchStrength * uTouchIntensity;
    if (activeAmt < 0.001) {
      return n;
    }

    vec3 helper = abs(n.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tangent = normalize(cross(helper, n));
    vec3 bitangent = normalize(cross(n, tangent));

    float eps = 0.018;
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
  cacheKey: string
): void {
  material.customProgramCacheKey = () => cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uLiquidAmount = uniforms.uLiquidAmount;
    shader.uniforms.uTouchPoint = uniforms.uTouchPoint;
    shader.uniforms.uTouchStrength = uniforms.uTouchStrength;
    shader.uniforms.uTouchRadius = uniforms.uTouchRadius;
    shader.uniforms.uTouchIntensity = uniforms.uTouchIntensity;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${HEAD_DISPLACEMENT_GLSL}`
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
        vec3 transformed = computeDisplacedPoint(position, normalize(normal));
        #ifdef USE_ALPHAHASH
          vPosition = vec3(position);
        #endif
        `
      );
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

  // Classic 4x4 ordered Bayer threshold matrix (normalized to 0..1)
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

    // Three-point editorial studio lighting
    vec3 keyDir = normalize(vec3(0.55, 0.72, 0.65));
    vec3 fillDir = normalize(vec3(-0.7, 0.25, 0.45));
    vec3 rimDir = normalize(vec3(-0.2, 0.45, -0.88));

    float key = max(dot(N, keyDir), 0.0);
    float fill = max(dot(N, fillDir), 0.0) * 0.28;
    float spec = pow(max(dot(reflect(-keyDir, N), V), 0.0), 28.0) * 0.62;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    float rim = fresnel * (0.45 + max(dot(N, rimDir), 0.0) * 0.55);

    // Sculptural tone value (0 = shadow/ink, 1 = highlight/paper)
    float luminance = clamp(0.11 + key * 0.72 + fill + spec + rim * 0.35, 0.0, 1.0);

    // Cursor touch disturbance bends the halftone grid & shifts ink density
    float touchDist = length(vLocalPos - uTouchPoint);
    float radius = max(uTouchRadius, 0.08);
    float touchMask = exp(-(touchDist * touchDist) / (radius * radius * 0.42)) * uTouchStrength * uTouchIntensity;
    float rippleRing = sin(touchDist * 26.0 - uTime * 9.0) * exp(-touchDist * (2.5 / radius)) * uTouchStrength * uTouchIntensity;

    // 45-degree rotated editorial halftone screen
    float angle = 0.78539816;
    mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
    vec2 screenCoord = gl_FragCoord.xy;
    vec2 warpedScreen = screenCoord + (screenCoord - vec2(0.0)) * 0.0;

    // Warp dots radially around the projected cursor contact point
    vec2 dirFromTouch = normalize(vLocalPos.xy - uTouchPoint.xy + vec2(0.0001));
    warpedScreen += dirFromTouch * touchMask * 14.0;

    float cellSize = 6.2;
    vec2 rotatedGrid = rot * warpedScreen / cellSize;
    vec2 cellId = floor(rotatedGrid);
    vec2 cellUv = fract(rotatedGrid) - 0.5;

    // Blend Bayer dither with circular dot coverage for crisp print texture
    float inkDensity = clamp(1.0 - luminance + rippleRing * 0.24 - touchMask * 0.12, 0.0, 1.0);
    float bayer = bayer4x4(cellId);
    float dotRadius = sqrt(clamp(inkDensity * 0.88 + (bayer - 0.5) * 0.22, 0.0, 0.92)) * 0.52;
    float distToDot = length(cellUv);
    float aa = max(fwidth(distToDot), 0.04);
    float dotMask = 1.0 - smoothstep(dotRadius - aa, dotRadius + aa, distToDot);

    // Choose ink dot tint blending effectAccent & ink for bold graphic contrast
    vec3 dotColor = mix(uInkColor, uAccentColor, 0.55 + touchMask * 0.35);
    vec3 paperColor = mix(uBgColor, uInkColor, 0.04);

    // Crisp dark contour rim keeps the bust silhouette unmistakable over matching paper
    float silhouette = smoothstep(0.68, 0.92, fresnel);
    vec3 finalColor = mix(paperColor, dotColor, max(dotMask, silhouette * 0.85));

    // Subtle accent halo right on the tactile contact zone
    finalColor = mix(finalColor, uAccentColor, clamp(touchMask * 0.28, 0.0, 0.32));

    gl_FragColor = vec4(finalColor, 1.0);
    #include <colorspace_fragment>
  }
`;
