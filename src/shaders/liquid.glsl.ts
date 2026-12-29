export const liquidVertexShader = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const liquidFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform vec3 uBgColor;
  uniform vec3 uLiquidColor;
  uniform vec3 uAccentColor;
  uniform float uQuality;

  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);

    int octaves = uQuality < 0.8 ? 3 : 4;
    for (int i = 0; i < 4; i++) {
      if (i >= octaves) break;
      value += amp * vnoise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return value;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

    vec2 ptr = uPointer * vec2(aspect * 0.14, 0.1);
    float ptrDist = length(p - ptr * 2.0);
    float ptrWave = sin(ptrDist * 7.5 - uTime * 2.0) * exp(-ptrDist * 3.2) * 0.014;
    vec2 warpedP = p - ptr * 0.28 + vec2(ptrWave, -ptrWave * 0.55);

    float t = uTime * 0.2;

    // Gentle organic domain warp
    vec2 q = vec2(
      fbm(warpedP * 1.25 + vec2(0.0, t * 0.5)),
      fbm(warpedP * 1.2 + vec2(3.8, -t * 0.38))
    );
    float field = fbm(warpedP * 1.05 + 1.35 * q + vec2(t * 0.22, -t * 0.14));

    // Keep upper editorial headline zone clear so serif typography reads on pure ground
    float heroClearance = smoothstep(0.28, 0.02, p.y);

    // Primary sweeping diagonal ink ribbon framing behind the sculptural bust
    float diagSlope = -0.14 * warpedP.x;
    float diagCurve = sin(warpedP.x * 2.1 + q.x * 2.3 + t * 0.65) * 0.18;
    float primaryDist = abs(warpedP.y + 0.23 - diagSlope - diagCurve - (field - 0.5) * 0.26);
    float primaryWidth = (0.055 + 0.052 * smoothstep(0.22, 0.85, q.y)) * (0.45 + 0.55 * heroClearance);
    float aa = max(fwidth(primaryDist), 0.0025);
    float ribbonMain = (1.0 - smoothstep(primaryWidth - aa, primaryWidth + aa * 1.7, primaryDist)) * heroClearance;

    // Secondary silky veil ribbon sweeping cleanly behind the lower curve
    float secondCurve = cos(warpedP.x * 1.65 - q.y * 2.0 - t * 0.45) * 0.2;
    float secondDist = abs(warpedP.y + 0.12 + secondCurve - (q.x - 0.5) * 0.24);
    float secondWidth = 0.022 + 0.032 * smoothstep(0.25, 0.9, field);
    float aa2 = max(fwidth(secondDist), 0.0025);
    float ribbonThin = (1.0 - smoothstep(secondWidth - aa2, secondWidth + aa2 * 2.0, secondDist)) * smoothstep(0.36, 0.08, p.y);

    // Subtle soft atmospheric wash behind the bust shoulders (no hard edge at viewport bottom)
    float softHalo = exp(-dot(p - vec2(0.0, -0.22), p - vec2(0.0, -0.22)) * 2.6) * 0.06;

    vec3 color = uBgColor;
    color = mix(color, uLiquidColor, clamp(ribbonThin * 0.2 + softHalo, 0.0, 0.32));

    float edgeMask = smoothstep(primaryWidth + 0.018, primaryWidth, primaryDist)
      * (1.0 - smoothstep(primaryWidth, primaryWidth - 0.01, primaryDist)) * heroClearance;
    color = mix(color, uAccentColor, edgeMask * 0.16);

    color = mix(color, uLiquidColor, ribbonMain * 0.92);

    float grain = (hash21(gl_FragCoord.xy + fract(uTime) * 11.0) - 0.5) * 0.006;
    color = clamp(color + grain, 0.0, 1.0);

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;
