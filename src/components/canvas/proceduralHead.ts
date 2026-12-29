import * as THREE from 'three';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gauss(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-d * d * 0.5);
}

function gauss2(
  a: number,
  muA: number,
  sigA: number,
  b: number,
  muB: number,
  sigB: number
): number {
  return gauss(a, muA, sigA) * gauss(b, muB, sigB);
}

/**
 * Generates a single watertight, C1-continuous sculptural editorial bust
 * (soft shoulders, slender neck, tapered jaw, cheekbones, orbital recesses,
 * nose bridge, subtle lips, and rounded cranium) with zero hard seams.
 */
export function createProceduralHeadGeometry(): THREE.BufferGeometry {
  const radialSegments = 128;
  const heightSegments = 124;

  const minY = -1.16;
  const maxY = 1.16;

  const vertexCount = (heightSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  let vIdx = 0;
  let uvIdx = 0;

  for (let iy = 0; iy <= heightSegments; iy++) {
    const v = iy / heightSegments;
    const baseY = THREE.MathUtils.lerp(minY, maxY, v);

    // Smooth continuous blend masks eliminate any step/collar discontinuity
    const shoulderToNeck = smoothstep(0.06, 0.34, v);
    const neckToHead = smoothstep(0.35, 0.54, v);
    const headT = THREE.MathUtils.clamp((v - 0.36) / 0.64, 0, 1);

    // Base oval dome for cranium (circular upper hemisphere arc prevents pointed crown)
    const skullOval = Math.pow(Math.max(0.0, Math.sin(headT * Math.PI)), 0.5);
    const crownT = THREE.MathUtils.clamp((v - 0.78) / 0.22, 0, 1);
    const crownDome = Math.sqrt(Math.max(0.0, 1.0 - crownT * crownT));
    const baseClose = smoothstep(0.0, 0.08, v);

    // Smooth anatomical widths (X) and depths (Z)
    const bustRx = THREE.MathUtils.lerp(0.84, 0.255, shoulderToNeck);
    const bustRz = THREE.MathUtils.lerp(0.36, 0.245, shoulderToNeck);

    const skullRx = (0.31 + smoothstep(0.45, 0.72, v) * 0.165) * (0.48 + 0.52 * skullOval);
    const skullRz = (0.35 + smoothstep(0.46, 0.72, v) * 0.19) * (0.48 + 0.52 * skullOval);

    // Gentle jaw tuck near the bottom of the face
    const jawPinch = 1.0 - gauss(v, 0.42, 0.045) * 0.11;

    let rx = THREE.MathUtils.lerp(bustRx, skullRx, neckToHead) * jawPinch;
    let rz = THREE.MathUtils.lerp(bustRz, skullRz, neckToHead);

    // Smoothly close top cranium dome & lower bust edge
    const crownFactor = v > 0.78 ? THREE.MathUtils.lerp(1.0, crownDome, smoothstep(0.78, 0.84, v)) : 1.0;
    rx *= (0.04 + 0.96 * baseClose) * (0.02 + 0.98 * crownFactor);
    rz *= (0.04 + 0.96 * baseClose) * (0.02 + 0.98 * crownFactor);

    // Natural cervical S-curve pushing the face slightly forward and occiput back
    const zCenter =
      THREE.MathUtils.lerp(-0.08, -0.015, shoulderToNeck) +
      gauss(v, 0.56, 0.13) * 0.065 -
      smoothstep(0.68, 0.95, v) * 0.06;

    // Gentle pole clamping avoids zero-length normals
    if (iy === 0 || iy === heightSegments) {
      rx = 0.002;
      rz = 0.002;
    }

    const headMask = smoothstep(0.4, 0.5, v) * (1.0 - smoothstep(0.92, 0.99, v));

    for (let ix = 0; ix <= radialSegments; ix++) {
      const u = ix / radialSegments;
      const theta = u * Math.PI * 2.0;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const angle = Math.atan2(sinT, cosT);
      const absAngle = Math.abs(angle);

      let x = sinT * rx;
      let y = baseY;
      let z = cosT * rz + zCenter;

      if (headMask > 0.001) {
        const chin = gauss2(v, 0.475, 0.042, absAngle, 0.0, 0.4) * 0.072;
        const jawCorner = gauss2(v, 0.525, 0.05, absAngle, 1.08, 0.34) * 0.036;
        const cheekbones = gauss2(v, 0.655, 0.056, absAngle, 0.68, 0.34) * 0.042;
        const eyeSocket = gauss2(v, 0.708, 0.036, absAngle, 0.36, 0.18) * -0.04;
        const brow = gauss2(v, 0.75, 0.025, absAngle, 0.3, 0.42) * 0.028;
        const noseBridge =
          smoothstep(0.6, 0.635, v) *
          (1.0 - smoothstep(0.735, 0.77, v)) *
          gauss(absAngle, 0.0, 0.11) *
          (0.062 + smoothstep(0.735, 0.635, v) * 0.042);
        const upperLip = gauss2(v, 0.562, 0.017, absAngle, 0.0, 0.21) * 0.026;
        const lowerLip = gauss2(v, 0.532, 0.018, absAngle, 0.0, 0.19) * 0.022;
        const lipGroove = gauss2(v, 0.547, 0.008, absAngle, 0.0, 0.19) * -0.012;
        const temples = gauss2(v, 0.765, 0.058, absAngle, 1.02, 0.24) * -0.018;
        const ear = gauss2(v, 0.675, 0.062, absAngle, 1.56, 0.12) * 0.035;
        const backSkull = gauss2(v, 0.755, 0.14, absAngle, Math.PI, 0.78) * 0.055;

        const radialPush =
          (chin +
            jawCorner +
            cheekbones +
            eyeSocket +
            brow +
            noseBridge +
            upperLip +
            lowerLip +
            lipGroove +
            temples +
            ear +
            backSkull) *
          headMask;

        x += sinT * radialPush * (absAngle > 1.2 ? 0.9 : 0.48);
        z += cosT * radialPush;

        // Subtle clean chin plane forward from neck
        if (v < 0.47 && cosT > 0.25) {
          const underChin = (1.0 - smoothstep(0.42, 0.47, v)) * smoothstep(0.25, 0.95, cosT);
          y -= underChin * 0.012;
        }
      }

      // Soft collarbone contour across upper chest
      if (v > 0.08 && v < 0.29) {
        const chestFront = smoothstep(0.25, 0.95, cosT);
        const clavicle = gauss(v, 0.195, 0.025) * gauss(absAngle, 0.58, 0.46) * 0.028;
        const sternum = gauss2(v, 0.205, 0.035, absAngle, 0.0, 0.2) * -0.018;
        z += (clavicle + sternum) * chestFront;
      }

      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = z;

      uvs[uvIdx * 2] = u;
      uvs[uvIdx * 2 + 1] = v;

      vIdx += 1;
      uvIdx += 1;
    }
  }

  const rowStride = radialSegments + 1;
  for (let iy = 0; iy < heightSegments; iy++) {
    for (let ix = 0; ix < radialSegments; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;

      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Stitch seam normals at u = 0 / u = 1 so metallic reflections remain continuous
  const normalAttr = geometry.getAttribute('normal');
  for (let iy = 0; iy <= heightSegments; iy++) {
    const startIdx = iy * rowStride;
    const endIdx = startIdx + radialSegments;
    const nx = (normalAttr.getX(startIdx) + normalAttr.getX(endIdx)) * 0.5;
    const ny = (normalAttr.getY(startIdx) + normalAttr.getY(endIdx)) * 0.5;
    const nz = (normalAttr.getZ(startIdx) + normalAttr.getZ(endIdx)) * 0.5;
    const len = Math.hypot(nx, ny, nz) || 1;
    normalAttr.setXYZ(startIdx, nx / len, ny / len, nz / len);
    normalAttr.setXYZ(endIdx, nx / len, ny / len, nz / len);
  }
  normalAttr.needsUpdate = true;

  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return geometry;
}
