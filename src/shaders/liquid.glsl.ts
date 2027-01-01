export const fullscreenVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const liquidVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 2; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // Divergence-free 2D curl noise keeps fluid swirling smoothly without clumping
  vec2 curlVelocity(vec2 p, float t) {
    float eps = 0.045;
    float n1 = fbm2(vec2(p.x, p.y + eps) + vec2(t * 0.16, -t * 0.12));
    float n2 = fbm2(vec2(p.x, p.y - eps) + vec2(t * 0.16, -t * 0.12));
    float n3 = fbm2(vec2(p.x + eps, p.y) + vec2(-t * 0.13, t * 0.16));
    float n4 = fbm2(vec2(p.x - eps, p.y) + vec2(-t * 0.13, t * 0.16));
    float dy = (n1 - n2) / (2.0 * eps);
    float dx = (n3 - n4) / (2.0 * eps);
    return vec2(dy, -dx);
  }
`;

/**
 * Pass 1: Update velocity field with ambient curl currents, damping, and pointer impulse.
 */
export const fluidVelocityFragmentShader = /* glsl */ `
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  uniform vec2 uPointer;
  uniform vec2 uPointerDelta;
  uniform float uPointerActive;
  uniform float uAspect;
  uniform float uTime;
  uniform float uDt;

  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    vec2 vel = texture2D(uVelocity, vUv).xy;

    // Self-advect velocity slightly for silky momentum carry-through
    vec2 backUv = clamp(vUv - vel * uDt * 0.28, 0.0, 1.0);
    vec2 advected = texture2D(uVelocity, backUv).xy;

    // Gentle divergence-free ambient curl field keeps fluid alive continuously
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.15;
    vec2 ambientCurl = curlVelocity(p, uTime) * 0.22;

    // Two subtle opposing vortex eddies sweep around the lower sculpture frame
    vec2 e1Pos = vec2(sin(uTime * 0.28) * 0.55 - 0.45, -0.18 + cos(uTime * 0.23) * 0.22);
    vec2 e1 = (vUv - 0.5) * vec2(uAspect, 1.0) - e1Pos;
    float e1D = length(e1) + 0.08;
    vec2 vortex1 = vec2(-e1.y, e1.x) / e1D * exp(-e1D * 2.5) * 0.26;

    vec2 e2Pos = vec2(cos(uTime * 0.24) * 0.55 + 0.45, -0.22 + sin(uTime * 0.21) * 0.2);
    vec2 e2 = (vUv - 0.5) * vec2(uAspect, 1.0) - e2Pos;
    float e2D = length(e2) + 0.08;
    vec2 vortex2 = vec2(e2.y, -e2.x) / e2D * exp(-e2D * 2.5) * 0.26;

    vec2 nextVel = advected * pow(0.32, uDt) + (ambientCurl + vortex1 + vortex2) * uDt * 1.45;

    // Inject interactive cursor drag impulse
    vec2 diff = (vUv - uPointer) * vec2(uAspect, 1.0);
    float splat = exp(-dot(diff, diff) / 0.011);
    nextVel += uPointerDelta * splat * uPointerActive * 3.8;

    // Soft boundary slowdown avoids harsh hard-edge bouncing
    vec2 edgeFade = smoothstep(0.0, 0.06, vUv) * smoothstep(1.0, 0.94, vUv);
    nextVel *= 0.85 + 0.15 * (edgeFade.x * edgeFade.y);

    // Clamp max velocity for numerical stability
    float speed = length(nextVel);
    if (speed > 1.8) {
      nextVel = nextVel * (1.8 / speed);
    }

    gl_FragColor = vec4(nextVel, 0.0, 1.0);
  }
`;

/**
 * Pass 2: Seed initial swirling ink composition on mount so frame 1 is immediately rich.
 */
export const fluidSeedFragmentShader = /* glsl */ `
  uniform float uAspect;
  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    vec2 warp = vec2(
      fbm3(p * 1.9 + vec2(1.2, 3.4)),
      fbm3(p * 1.9 + vec2(5.1, -2.3))
    );
    vec2 q = p + (warp - 0.5) * 0.55;

    // Layered marbled silk plumes across center-lower & flanking diagonals
    float wave1 = sin(q.x * 2.6 + q.y * 1.9 + fbm3(q * 2.4) * 3.2);
    float plumeA = exp(-pow(q.y + 0.18 - wave1 * 0.16, 2.0) * 15.0) * 0.78;

    float wave2 = cos(q.x * 2.1 - q.y * 2.5 + warp.x * 2.6);
    float plumeB = exp(-pow(q.y + 0.06 + wave2 * 0.2, 2.0) * 22.0) * 0.45;

    float leftCloud = exp(-dot(q - vec2(-0.55, -0.14), q - vec2(-0.55, -0.14)) * 3.6) * 0.7;
    float rightCloud = exp(-dot(q - vec2(0.58, -0.18), q - vec2(0.58, -0.18)) * 3.4) * 0.65;

    float heroSoft = smoothstep(0.38, -0.05, p.y);
    float density = clamp((plumeA + plumeB + leftCloud + rightCloud) * (0.35 + 0.65 * heroSoft), 0.0, 1.0);
    float accentDye = clamp(plumeB * 0.9 + smoothstep(0.3, 0.9, warp.y) * density * 0.45, 0.0, 1.0);

    gl_FragColor = vec4(density, accentDye, 0.0, 1.0);
  }
`;

/**
 * Pass 3: Semi-Lagrangian dye advection with gentle ambient ink emitters & pointer splash.
 */
export const fluidDyeFragmentShader = /* glsl */ `
  uniform sampler2D uDye;
  uniform sampler2D uVelocity;
  uniform vec2 uTexelSize;
  uniform vec2 uPointer;
  uniform float uPointerSpeed;
  uniform float uPointerActive;
  uniform float uAspect;
  uniform float uTime;
  uniform float uDt;

  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    vec2 vel = texture2D(uVelocity, vUv).xy;
    vec2 backUv = clamp(vUv - vel * uDt * 0.26, 0.0, 1.0);

    // Subtle 5-tap diffusion smooths advection steps into silky watercolor ink
    vec2 ox = vec2(uTexelSize.x * 1.15, 0.0);
    vec2 oy = vec2(0.0, uTexelSize.y * 1.15);
    vec2 center = texture2D(uDye, backUv).xy;
    vec2 blur = (
      texture2D(uDye, clamp(backUv + ox, 0.0, 1.0)).xy +
      texture2D(uDye, clamp(backUv - ox, 0.0, 1.0)).xy +
      texture2D(uDye, clamp(backUv + oy, 0.0, 1.0)).xy +
      texture2D(uDye, clamp(backUv - oy, 0.0, 1.0)).xy
    ) * 0.25;

    vec2 dye = mix(center, blur, 0.14);

    // Crisp decay keeps ink tendrils distinct and sculpted instead of foggy
    float decay = pow(0.54, uDt);
    dye *= decay;

    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);

    // Three slowly drifting organic ink emitters keep the canvas continuously alive
    vec2 s1 = vec2(
      -0.6 + sin(uTime * 0.36) * 0.28,
      -0.18 + cos(uTime * 0.29) * 0.16
    );
    vec2 s2 = vec2(
      0.6 + cos(uTime * 0.31) * 0.28,
      -0.2 + sin(uTime * 0.25) * 0.16
    );
    vec2 s3 = vec2(
      sin(uTime * 0.23) * 0.45,
      -0.32 + cos(uTime * 0.34) * 0.11
    );

    float emit1 = exp(-dot(p - s1, p - s1) / 0.022) * (0.65 + 0.35 * sin(uTime * 0.95));
    float emit2 = exp(-dot(p - s2, p - s2) / 0.024) * (0.65 + 0.35 * cos(uTime * 0.78 + 1.4));
    float emit3 = exp(-dot(p - s3, p - s3) / 0.028) * (0.55 + 0.45 * sin(uTime * 0.68 + 2.8));

    float ambientDye = (emit1 + emit2 + emit3) * uDt * 1.1;
    float ambientAccent = (emit2 * 0.92 + emit3 * 0.55) * uDt * 1.0;

    // Interactive cursor ink bloom proportional to drag velocity
    vec2 ptrDiff = (vUv - uPointer) * vec2(uAspect, 1.0);
    float ptrFalloff = exp(-dot(ptrDiff, ptrDiff) / 0.0055);
    float ptrInject = ptrFalloff * uPointerActive * (0.1 + clamp(uPointerSpeed * 9.0, 0.0, 1.25)) * uDt * 2.6;

    dye.x = clamp(dye.x + ambientDye + ptrInject, 0.0, 1.0);
    dye.y = clamp(dye.y + ambientAccent + ptrInject * 0.9, 0.0, 1.0);

    gl_FragColor = vec4(dye, 0.0, 1.0);
  }
`;

/**
 * Pass 4 (Composite): Render liquid height-field shading, translucent ink veils,
 * pearlescent specular ridges, and subtle paper grain directly from the dye buffer.
 */
export const liquidCompositeFragmentShader = /* glsl */ `
  uniform sampler2D uDye;
  uniform vec2 uTexelSize;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform vec3 uBgColor;
  uniform vec3 uLiquidColor;
  uniform vec3 uAccentColor;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  void main() {
    vec2 sampleDye = texture2D(uDye, vUv).xy;
    float d = sampleDye.x;
    float accentMix = sampleDye.y;

    // Central difference gradient produces tactile liquid surface normals & silky specular sheen
    vec2 stepUv = uTexelSize * 2.2;
    float dL = texture2D(uDye, clamp(vUv - vec2(stepUv.x, 0.0), 0.0, 1.0)).x;
    float dR = texture2D(uDye, clamp(vUv + vec2(stepUv.x, 0.0), 0.0, 1.0)).x;
    float dD = texture2D(uDye, clamp(vUv - vec2(0.0, stepUv.y), 0.0, 1.0)).x;
    float dU = texture2D(uDye, clamp(vUv + vec2(0.0, stepUv.y), 0.0, 1.0)).x;

    vec3 normal = normalize(vec3((dL - dR) * 5.2, (dD - dU) * 5.2, 1.0));
    vec3 lightDir = normalize(vec3(0.42, 0.68, 0.62));
    vec3 viewDir = vec3(0.0, 0.0, 1.0);
    vec3 halfVec = normalize(lightDir + viewDir);

    float spec = pow(max(dot(normal, halfVec), 0.0), 26.0);
    float rim = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);

    // Keep top editorial headline clean while allowing soft atmospheric mist to drift up
    float headlineEase = smoothstep(0.95, 0.54, vUv.y);
    float density = d * (0.18 + 0.82 * headlineEase);

    // Layered marbled liquid ink: feathered mist -> mid translucent curl -> deep silk core
    float mist = smoothstep(0.08, 0.42, density) * 0.22;
    float body = smoothstep(0.24, 0.7, density) * 0.58;
    float core = smoothstep(0.52, 0.94, density) * 0.85;

    vec3 inkTone = mix(uLiquidColor, uAccentColor, smoothstep(0.1, 0.85, accentMix) * 0.48);

    vec3 color = uBgColor;
    color = mix(color, inkTone, mist);
    color = mix(color, uLiquidColor, body * 0.58);
    color = mix(color, inkTone, core * 0.74);

    // Theme-aware specular crest sheen prevents white washout on dark Obsidian backgrounds
    float bgLuma = dot(uBgColor, vec3(0.2126, 0.7152, 0.0722));
    float isDarkBg = smoothstep(0.22, 0.04, bgLuma);
    float crestMask = smoothstep(0.16, 0.62, density);
    vec3 lightSheen = mix(uBgColor, vec3(1.0), 0.32);
    vec3 darkSheen = mix(uLiquidColor, uAccentColor, 0.28);
    vec3 sheenColor = mix(lightSheen, darkSheen, isDarkBg);
    float sheenStrength = mix(0.24, 0.36, isDarkBg);
    color = mix(color, sheenColor, spec * crestMask * sheenStrength);
    color += (uAccentColor - uLiquidColor) * rim * crestMask * mix(0.12, 0.08, isDarkBg);

    // Fine anti-banding editorial paper grain
    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 19.0) - 0.5) * 0.008;
    color = clamp(color + grain, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * Analytic fallback fluid shader used only when WebGL float/half-float FBOs are unavailable.
 */
export const liquidFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform vec3 uBgColor;
  uniform vec3 uLiquidColor;
  uniform vec3 uAccentColor;
  uniform float uQuality;

  varying vec2 vUv;

  ${NOISE_GLSL}

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    vec2 ptr = uPointer * vec2(aspect * 0.25, 0.18);

    float t = uTime * 0.26;
    vec2 q = curlVelocity(p * 1.45 - ptr * 0.35, t) * 0.32;
    vec2 r = vec2(
      fbm3(p * 1.65 + q * 1.8 + vec2(t * 0.2, -t * 0.15)),
      fbm3(p * 1.65 - q * 1.4 + vec2(-t * 0.16, t * 0.22))
    );
    float d = fbm3(p * 1.35 + r * 2.15 + vec2(0.0, -t * 0.12));

    float headlineEase = smoothstep(0.94, 0.52, vUv.y);
    float fluid = smoothstep(0.26, 0.78, d) * (0.28 + 0.72 * headlineEase);

    vec3 inkTone = mix(uLiquidColor, uAccentColor, r.y * 0.5);
    vec3 color = mix(uBgColor, inkTone, fluid * 0.78);
    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 13.0) - 0.5) * 0.008;
    color = clamp(color + grain, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
