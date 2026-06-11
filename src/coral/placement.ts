/**
 * Colony placement: seeded dart-throwing over the reef footprint, gated by a
 * low-frequency noise mask so colonies form dense thickets separated by open
 * sand channels (real reefs are patchy, not uniformly scattered).
 *
 * Each accepted site is seated on the terrain via heightAt(), filtered for
 * slope, and oriented mostly-upright with a slight terrain-following tilt
 * plus a random yaw.
 */

import * as THREE from 'three/webgpu';
import { forkRng, range } from '../core/prng';
import { ValueNoise2D } from '../core/noise';
import { type SpeciesName } from './colony';

const UP = new THREE.Vector3(0, 1, 0);

// -- Tunables -----------------------------------------------------------
const FOOTPRINT_RADIUS = 22; // reef patch radius (m), inside fog's useful range
const MAX_COLONIES = 70; // density constant; wired to the lil-gui slider later
const MAX_ATTEMPTS = 6000;
const MIN_SPACING = 1.3; // metres between colony bases
const PATCH_FREQ = 0.04; // 1/m — wavelength ≈ 25 m → a few thickets across the footprint
const PATCH_LO = 0.45, PATCH_HI = 0.7; // smoothstep band: below LO = bare sand channel
const MAX_SLOPE_NY = 0.6; // reject sites whose terrain normal has y below this
const TILT_FOLLOW = 0.35; // 0 = always upright, 1 = fully normal-aligned
/** Species mix (wired to the species-mix slider later). Picked with a single
 *  rng draw, same as M2's coin, so placement positions are seed-stable. */
const SPECIES_MIX: [SpeciesName, number][] = [
  ['staghorn', 0.3],
  ['table', 0.2],
  ['seafan', 0.15],
  ['massive', 0.2],
  ['soft', 0.15],
];
// ------------------------------------------------------------------------

function pickSpecies(u: number): SpeciesName {
  let acc = 0;
  for (const [name, w] of SPECIES_MIX) {
    acc += w;
    if (u < acc) return name;
  }
  return SPECIES_MIX[SPECIES_MIX.length - 1][0];
}

export interface Placement {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  species: SpeciesName;
  /** Stable placement index — keys the colony's forked RNG stream. */
  index: number;
}

/** Terrain normal via central differences of the heightfield. */
function terrainNormal(heightAt: (x: number, z: number) => number, x: number, z: number): THREE.Vector3 {
  const e = 0.35;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return new THREE.Vector3(-dx, 2 * e, -dz).normalize();
}

export function scatterColonies(
  seed: string,
  heightAt: (x: number, z: number) => number,
): Placement[] {
  const rng = forkRng(seed, 'placement');
  const patches = new ValueNoise2D(forkRng(seed, 'coral-patches'));

  const placements: Placement[] = [];
  const taken: { x: number; z: number }[] = [];

  for (let attempt = 0; attempt < MAX_ATTEMPTS && placements.length < MAX_COLONIES; attempt++) {
    // Uniform dart on the footprint disc.
    const r = Math.sqrt(rng()) * FOOTPRINT_RADIUS;
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    // Patchiness gate: acceptance probability follows the low-frequency mask.
    const mask = patches.sample(x * PATCH_FREQ, z * PATCH_FREQ);
    if (rng() >= THREE.MathUtils.smoothstep(mask, PATCH_LO, PATCH_HI)) continue;

    // Personal space.
    if (taken.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < MIN_SPACING ** 2)) continue;

    // Seat on terrain; skip slopes too steep for a colony to establish.
    const normal = terrainNormal(heightAt, x, z);
    if (normal.y < MAX_SLOPE_NY) continue;
    const position = new THREE.Vector3(x, heightAt(x, z) - 0.05, z); // sunk slightly into the sand

    // Mostly upright (light-seeking) with a slight terrain-following tilt,
    // then a random yaw so colonies don't all face the same way.
    const align = new THREE.Quaternion().setFromUnitVectors(UP, normal);
    const quaternion = new THREE.Quaternion()
      .slerp(align, TILT_FOLLOW)
      .multiply(new THREE.Quaternion().setFromAxisAngle(UP, range(rng, 0, Math.PI * 2)));

    const species = pickSpecies(rng());
    placements.push({ position, quaternion, species, index: placements.length });
    taken.push({ x, z });
  }

  return placements;
}
