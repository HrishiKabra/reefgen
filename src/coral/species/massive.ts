/**
 * Massive corals (Porites / brain-like domes) — noise-displaced spheres.
 *
 * A small set of pre-displaced geometry VARIANTS is built once per seed;
 * every massive colony instances one of them with its own yaw, scale and
 * color, so a handful of unique lumps reads as dozens of distinct heads.
 * (Brain-texture fragment pattern remains a stretch goal — skipped.)
 */

import * as THREE from 'three/webgpu';
import { forkRng } from '../../core/prng';
import { ValueNoise2D } from '../../core/noise';

// -- Tunables -----------------------------------------------------------
export const VARIANT_COUNT = 5;
const DETAIL = 3; // icosphere subdivision (642 verts)
const NOISE_FREQ = 2.6;
const AMPLITUDE = 0.26; // radial displacement
const SQUASH = 0.65; // dome, not ball
// ------------------------------------------------------------------------

/** Build the per-seed displaced dome variants (unit radius, squashed Y). */
export function buildMassiveVariants(seed: string): THREE.BufferGeometry[] {
  const variants: THREE.BufferGeometry[] = [];
  for (let v = 0; v < VARIANT_COUNT; v++) {
    const noise = new ValueNoise2D(forkRng(seed, `massive-variant:${v}`));
    const geometry = new THREE.IcosahedronGeometry(1, DETAIL);
    const pos = geometry.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).normalize();
      // Sample 2D noise on the sphere via three axis-pair projections —
      // seam-free and position-derived, so duplicated seam verts agree.
      const f =
        (noise.fbm(p.x * NOISE_FREQ + 10, p.y * NOISE_FREQ + 20, 4) +
          noise.fbm(p.y * NOISE_FREQ + 30, p.z * NOISE_FREQ + 40, 4) +
          noise.fbm(p.z * NOISE_FREQ + 50, p.x * NOISE_FREQ + 60, 4)) / 3;
      const ridged = 1 - Math.abs(2 * f - 1); // creased, coral-head lumps
      const r = 1 + AMPLITUDE * (ridged - 0.5);
      pos.setXYZ(i, p.x * r, p.y * r * SQUASH, p.z * r);
    }
    geometry.computeVertexNormals();
    variants.push(geometry);
  }
  return variants;
}
