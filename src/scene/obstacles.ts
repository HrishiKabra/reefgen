/**
 * ObstacleGrid — the coarse spatial approximation fish steer against.
 *
 * Fish never test the ~10k coral instances. Instead, a 64×64 grid over the
 * reef stores a CLEARANCE FLOOR per cell: terrain height plus the tallest
 * coral whose conservative bounding cylinder touches that cell, plus margin.
 * Built once from the 70 colony placements (seeded ⇒ deterministic), then
 * queried in O(1) with bilinear sampling. Fish keep daylight above the
 * tallest thing in a cell rather than threading branches — which is what
 * real schools do over a reef anyway.
 */

import { type Placement } from '../coral/placement';
import { type SpeciesName } from '../coral/colony';

const GRID = 64;
const EXTENT = 30; // grid covers x,z ∈ [-EXTENT, EXTENT]
const CELL = (2 * EXTENT) / GRID;
const TERRAIN_MARGIN = 0.4; // daylight above bare sand
const CORAL_MARGIN = 0.5; // daylight above coral tops

/** Conservative per-species bounding cylinders (height, radius — metres). */
const SPECIES_BOUNDS: Record<SpeciesName, { h: number; r: number }> = {
  staghorn: { h: 1.3, r: 0.9 },
  table: { h: 0.9, r: 1.6 },
  seafan: { h: 1.1, r: 0.6 },
  massive: { h: 0.9, r: 1.1 },
  soft: { h: 0.5, r: 0.5 },
};

export interface ObstacleGrid {
  /** Minimum safe Y at (x, z) — bilinear-sampled. */
  clearanceAt(x: number, z: number): number;
  /** XZ gradient of the clearance field — points uphill (toward obstacles). */
  gradientAt(x: number, z: number): { x: number; z: number };
}

export function buildObstacleGrid(
  placements: Placement[],
  heightAt: (x: number, z: number) => number,
): ObstacleGrid {
  const data = new Float32Array(GRID * GRID);

  // Base: terrain + margin at every cell centre.
  for (let iz = 0; iz < GRID; iz++) {
    for (let ix = 0; ix < GRID; ix++) {
      const x = -EXTENT + (ix + 0.5) * CELL;
      const z = -EXTENT + (iz + 0.5) * CELL;
      data[iz * GRID + ix] = heightAt(x, z) + TERRAIN_MARGIN;
    }
  }

  // Splat each colony's bounding cylinder (raise the floor where it lands).
  for (const pl of placements) {
    const b = SPECIES_BOUNDS[pl.species];
    const top = pl.position.y + b.h + CORAL_MARGIN;
    const ix0 = Math.max(0, Math.floor((pl.position.x - b.r + EXTENT) / CELL));
    const ix1 = Math.min(GRID - 1, Math.floor((pl.position.x + b.r + EXTENT) / CELL));
    const iz0 = Math.max(0, Math.floor((pl.position.z - b.r + EXTENT) / CELL));
    const iz1 = Math.min(GRID - 1, Math.floor((pl.position.z + b.r + EXTENT) / CELL));
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const cx = -EXTENT + (ix + 0.5) * CELL;
        const cz = -EXTENT + (iz + 0.5) * CELL;
        const dx = cx - pl.position.x;
        const dz = cz - pl.position.z;
        if (dx * dx + dz * dz <= b.r * b.r) {
          const i = iz * GRID + ix;
          if (top > data[i]) data[i] = top;
        }
      }
    }
  }

  const clearanceAt = (x: number, z: number): number => {
    // Continuous cell coords, clamped to the interior so edges extend outward.
    const fx = Math.min(GRID - 1.001, Math.max(0, (x + EXTENT) / CELL - 0.5));
    const fz = Math.min(GRID - 1.001, Math.max(0, (z + EXTENT) / CELL - 0.5));
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const a = data[iz * GRID + ix];
    const b = data[iz * GRID + ix + 1];
    const c = data[(iz + 1) * GRID + ix];
    const d = data[(iz + 1) * GRID + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };

  const gradientAt = (x: number, z: number): { x: number; z: number } => ({
    x: (clearanceAt(x + CELL, z) - clearanceAt(x - CELL, z)) / (2 * CELL),
    z: (clearanceAt(x, z + CELL) - clearanceAt(x, z - CELL)) / (2 * CELL),
  });

  return { clearanceAt, gradientAt };
}
