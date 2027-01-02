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
  uniform vec3 uTouchVelocity;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;
  uniform vec3 uBgColor;
  uniform vec3 uInkColor;
  uniform vec3 uAccentColor;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  // High-entropy hash without sin() banding artifacts
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
  }

  // Interleaved gradient noise (blue-noise-like, no grid repetition)
  float interleavedGradientNoise(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  // 3-octave organic fBM for smoky ink dispersion and irregular clusters
  float fbm3(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += amp * valueNoise(p);
      p = m * p * 2.07 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  // Jittered stochastic stipple layer (organic uneven dots, zero visible grid)
  float stochasticStipple(vec2 p, float density, float dotScale) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 jitter = hash22(cell);
    vec2 offset = 0.16 + 0.68 * jitter;
    float rnd = hash12(cell + vec2(19.7, 73.1));

    // Only emit dots probabilistically based on density so highlights stay airy and scatter organically
    float threshold = smoothstep(rnd - 0.18, rnd + 0.18, density);
    float d = length(f - offset);
    float radius = dotScale * (0.28 + 0.42 * jitter.x) * (0.55 + 0.75 * density);
    float dotShape = 1.0 - smoothstep(radius * 0.42, radius + 0.08, d);
    return dotShape * threshold;
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Sculptural 3-point lighting with rich tonal depth (deep shadows → airy highlights)
    vec3 keyDir = normalize(vec3(0.58, 0.70, 0.62));
    vec3 fillDir = normalize(vec3(-0.72, 0.22, 0.40));
    vec3 rimDir = normalize(vec3(-0.22, 0.48, -0.86));

    float key = max(dot(N, keyDir), 0.0);
    float fill = max(dot(N, fillDir), 0.0) * 0.24;
    float bounce = max(dot(N, vec3(0.0, -1.0, 0.25)), 0.0) * 0.09;
    float spec = pow(max(dot(reflect(-keyDir, N), V), 0.0), 30.0) * 0.56;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    float rim = fresnel * (0.34 + max(dot(N, rimDir), 0.0) * 0.62);

    float luminance = clamp(0.05 + key * 0.78 + fill + bounce + spec + rim * 0.24, 0.0, 1.0);

    // Touch dispersion field around hovered cursor point (radial splash + directional drag)
    float touchDist = length(vLocalPos - uTouchPoint);
    float radius = max(uTouchRadius, 0.08);
    float touchActive = clamp(uTouchStrength * uTouchIntensity, 0.0, 2.0);
    float touchMask = exp(-(touchDist * touchDist) / (radius * radius * 0.44)) * touchActive;
    float scatterBreak = smoothstep(0.0, radius * 0.68, touchDist);

    // Directional velocity streak field inspired by fluid halftone/particle wind trails
    float velSpeed = length(uTouchVelocity.xy);
    vec2 velDir = velSpeed > 0.002 ? normalize(uTouchVelocity.xy) : vec2(1.0, 0.0);
    float velBoost = clamp(velSpeed * 1.9, 0.0, 1.4);

    // Push screen-space grain along drag vector + radial outward splash + gentle organic curl
    vec2 screenPos = gl_FragCoord.xy;
    vec2 dirFromTouch = normalize(vLocalPos.xy - uTouchPoint.xy + vec2(0.0001));
    float slowDrift = uTime * 0.08;
    vec2 swirl = vec2(
      fbm3(screenPos * 0.018 + vec2(slowDrift, -slowDrift)),
      fbm3(screenPos * 0.018 + vec2(9.4 - slowDrift, 4.2 + slowDrift))
    ) - 0.5;
    vec2 dragWarp = velDir * velBoost * 38.0 * touchMask;
    vec2 warpedScreen = screenPos + dirFromTouch * touchMask * 22.0 + dragWarp + swirl * (3.5 + touchMask * 18.0);

    // Organic dispersion field anchored subtly to surface + screen for realistic ink bleed
    float macroCloud = fbm3(warpedScreen * 0.022 + vLocalPos.xy * 1.65);
    float microCloud = fbm3(warpedScreen * 0.085 - vLocalPos.yz * 2.4);
    float cloudBias = (macroCloud - 0.5) * 0.34 + (microCloud - 0.5) * 0.22;

    // Right at touch epicenter, thin the surface tone strongly so GPU particle ribbons tear free
    float shearThin = mix(1.0, scatterBreak * 0.58 + 0.42 - velBoost * 0.14 * touchMask, clamp(touchActive * 0.9, 0.0, 1.0));
    float liftVoid = clamp(shearThin, 0.14, 1.0);
    float rawInk = pow(clamp(1.0 - luminance, 0.0, 1.0), 1.12);

    // Spread tonal transition into a wide, misty, dispersed gradient band
    float midtoneBand = sin(clamp(rawInk, 0.0, 1.0) * 3.14159265);
    float dispersionAmt = 0.28 + midtoneBand * 0.28 + touchMask * 0.36;
    float inkDensity = clamp(rawInk * liftVoid + cloudBias * dispersionAmt, 0.0, 1.0);

    // Layer 1: Fine blue-noise / stochastic micro-grain (1px photographic stipple)
    float ign = interleavedGradientNoise(warpedScreen);
    float fineHash = hash12(floor(warpedScreen) + vec2(11.3, 47.9));
    float fineThreshold = mix(ign, fineHash, 0.58);
    float fineScatter = smoothstep(fineThreshold - 0.12, fineThreshold + 0.12, inkDensity * 1.08);

    // Layer 2: Jittered macro-stipple specks (varied organic dot sizes breaking up gradients)
    float macroDots = stochasticStipple(warpedScreen * 0.44, clamp(inkDensity * 1.15 - 0.04, 0.0, 1.0), 0.46);
    float dustDots = stochasticStipple(warpedScreen * 0.82 + vec2(37.2, 13.7), clamp(inkDensity * 0.92 + midtoneBand * 0.18 + touchMask * 0.22, 0.0, 1.0), 0.38);

    // Layer 3: Pale grain speckles breaking back through deep dark shadows (just like reference)
    float darkZone = smoothstep(0.52, 0.98, rawInk);
    float paleSpeck = step(0.86 - midtoneBand * 0.14 - touchMask * 0.12, hash12(floor(warpedScreen * 0.95) + vec2(5.1, 83.4))) * darkZone;
    float paleDust = stochasticStipple(warpedScreen * 0.52 + vec2(14.0, 91.0), darkZone * (0.22 + microCloud * 0.28 + touchMask * 0.25), 0.32);

    // Pure stipple halftone alpha — no solid opaque bust fill behind the dots
    // Combine fine micro-grain + varied jittered dots so tones alone sculpt the head
    float softMist = smoothstep(0.28, 0.94, inkDensity) * 0.22;
    float stippleMix = max(fineScatter * 0.92, max(macroDots * 1.0, dustDots * 0.78));
    float coverage = clamp(max(stippleMix, softMist), 0.0, 1.0);

    // Dispersed stipple silhouette contour keeps the sculpture shape readable on all sides
    float edgeMask = smoothstep(0.52, 0.94, fresnel);
    float edgeDisperse = edgeMask * (0.38 + 0.62 * smoothstep(fineThreshold - 0.14, fineThreshold + 0.14, 0.56 + macroCloud * 0.38));
    coverage = clamp(max(coverage, edgeDisperse * 0.92) - max(paleSpeck * 0.58, paleDust * 0.45), 0.0, 1.0);

    // Subtle lift-out fade at hover epicenter so particles visibly tear free into thin air
    float hoverPeel = mix(1.0, 0.24 + scatterBreak * 0.76, clamp(touchActive * 0.85, 0.0, 1.0));
    float finalAlpha = clamp(coverage * hoverPeel, 0.0, 1.0);

    vec3 shadowInk = mix(uInkColor, uAccentColor, 0.22 + touchMask * 0.38);

    // Transparent background lets the typography & fluid backdrop shine through the dots
    gl_FragColor = vec4(shadowInk, finalAlpha);
    #include <colorspace_fragment>
  }
`;

/**
 * GPU scatter particle layer (THREE.Points) active exclusively on halftone-dither.
 * Supports directional velocity ribbon trails (SPLASH / DRIFT / TRAILS) and smooth
 * re-coalescing (GATHER) back into the resting sculpture silhouette.
 */
export const halftoneParticlesVertexShader = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aNormal;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uActiveOpacity;
  uniform vec3 uTouchPoint;
  uniform vec3 uTouchVelocity;
  uniform vec3 uTrailVelocity;
  uniform float uTrailLag;
  uniform float uTouchStrength;
  uniform float uTouchRadius;
  uniform float uTouchIntensity;

  varying float vScatter;
  varying float vAlpha;
  varying float vSeed;
  varying float vTrail;

  void main() {
    float dist = length(position - uTouchPoint);
    float radius = max(uTouchRadius * 1.48, 0.18);
    float influence = exp(-(dist * dist) / (radius * radius * 0.52));
    float scatterAmt = influence * uTouchStrength * uTouchIntensity;

    // Dominant directional flow from pointer sweep (falls back to gentle rightward drift like wind ribbons)
    float speed = length(uTrailVelocity);
    vec3 flowDir = speed > 0.015 ? normalize(uTrailVelocity) : vec3(0.94, 0.14, 0.30);
    float flowPower = clamp(speed * 1.65, 0.0, 1.85);

    // Individual particle variation creates uneven layered streaks rather than a rigid shell
    float layerVar = 0.35 + aSeed * 1.25;
    float lagOffset = uTrailLag * (0.28 + aSeed * 0.52);

    // Radial splash outward + organic curl turbulence + directional ribbon drag
    vec3 away = normalize(position - uTouchPoint + aNormal * 0.35 + vec3(0.0001));
    float phase = uTime * 2.15 + aSeed * 6.2831;
    vec3 curl = vec3(
      sin(phase + position.y * 4.5),
      cos(phase * 0.85 + position.x * 4.8),
      sin(phase * 1.15 + position.z * 3.9)
    );

    // Directional wind-ribbon push (stronger on higher-lag trail pass)
    vec3 streakPush = flowDir * (0.14 + flowPower * 0.58 + lagOffset * 0.55) * layerVar;
    vec3 radialSplash = away * (0.16 + aSeed * 0.28) * (1.0 - uTrailLag * 0.35);
    vec3 swirlDrift = curl * (0.08 + aSeed * 0.11 + uTrailLag * 0.08);

    // Subtle persistent atmospheric dust along the sculpture even at rest
    float ambientDrift = (0.006 + 0.018 * aSeed * (0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 18.0))) * uActiveOpacity;
    vec3 displaced = position
      + aNormal * ambientDrift
      + (streakPush + radialSplash + swirlDrift) * scatterAmt;

    // Slight trailing wake along negative instant velocity for silky motion feel
    displaced -= uTouchVelocity * (uTrailLag * 0.24 * layerVar) * scatterAmt;

    vScatter = clamp(scatterAmt * 1.25, 0.0, 1.0);
    vSeed = aSeed;
    vTrail = uTrailLag;

    // Trail echo stays subtle and fades gently into background distance
    float trailFade = mix(1.0, 0.55 * (0.35 + 0.65 * vScatter), uTrailLag);
    float distTaper = 1.0 - smoothstep(0.65, 1.65, length(displaced - position));
    // Richer resting opacity so floating dots clearly sculpt the bust shape even without solid fill
    vAlpha = uActiveOpacity * trailFade * distTaper * (0.28 + 0.30 * aSeed + 0.62 * vScatter);

    vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
    float trailShrink = mix(1.0, 0.72, uTrailLag);
    float baseSize = (0.9 + aSeed * 1.25 + vScatter * 2.4) * trailShrink * uPixelRatio;
    gl_PointSize = baseSize * (4.2 / max(-mvPosition.z, 0.8));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const halftoneParticlesFragmentShader = /* glsl */ `
  uniform vec3 uInkColor;
  uniform vec3 uAccentColor;

  varying float vScatter;
  varying float vAlpha;
  varying float vSeed;
  varying float vTrail;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    // Crisp pinpoint grain with slightly softer tail on trailing echo layer
    float innerEdge = mix(0.22 + vSeed * 0.14, 0.12 + vSeed * 0.1, vTrail);
    float alpha = (1.0 - smoothstep(innerEdge, 0.48, d)) * vAlpha;
    vec3 color = mix(uInkColor, uAccentColor, 0.30 + vScatter * 0.48 + vTrail * 0.16);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;
