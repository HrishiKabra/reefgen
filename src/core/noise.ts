/**
 * Seeded 2D value noise + FBM, used on the CPU to sculpt the seabed.
 * Deterministic: built from a permutation table shuffled by our PRNG,
 * so the same seed always produces the same terrain.
 */

import { type Rng } from './prng';

const TABLE_SIZE = 256;

export class ValueNoise2D {
  /** Random values on the lattice, indexed through a shuffled permutation table. */
  private perm: Uint8Array;
  private values: Float32Array;

  constructor(rng: Rng) {
    this.values = new Float32Array(TABLE_SIZE);
    for (let i = 0; i < TABLE_SIZE; i++) this.values[i] = rng();

    // Fisher–Yates shuffle of 0..255, doubled to avoid index wrapping.
    const p = new Uint8Array(TABLE_SIZE * 2);
    for (let i = 0; i < TABLE_SIZE; i++) p[i] = i;
    for (let i = TABLE_SIZE - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < TABLE_SIZE; i++) p[TABLE_SIZE + i] = p[i];
    this.perm = p;
  }

  private lattice(ix: number, iy: number): number {
    return this.values[this.perm[this.perm[ix & 255] + (iy & 255)]];
  }

  /** Smooth value noise in [0, 1]. */
  sample(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    // Quintic fade for C2-continuous interpolation (no visible lattice creases).
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

    const a = this.lattice(ix, iy);
    const b = this.lattice(ix + 1, iy);
    const c = this.lattice(ix, iy + 1);
    const d = this.lattice(ix + 1, iy + 1);

    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return ab + (cd - ab) * v;
  }

  /** Fractal Brownian motion: `octaves` layers of noise, each finer and fainter. Output roughly [0, 1]. */
  fbm(x: number, y: number, octaves: number, lacunarity = 2.0, gain = 0.5): number {
    let amp = 0.5;
    let freq = 1.0;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.sample(x * freq, y * freq);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }
}
