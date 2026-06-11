/**
 * Fish assembly: seeded school populations + the solitary patroller.
 * Same seed ⇒ same school count, sizes, species looks, spawn tableau and
 * patrol loop. (Trajectories thereafter evolve with sim time, as any live
 * simulation does.)
 */

import * as THREE from 'three/webgpu';
import { forkRng, range, rangeInt } from '../core/prng';
import { type ObstacleGrid } from '../scene/obstacles';
import { School, type SchoolParams } from './boids';
import { Solitary } from './solitary';

/** Reef-fish looks: silver fusilier, yellow tang, green chromis. */
const FISH_TINTS = [
  { h: 0.55, s: 0.25, l: 0.72 },
  { h: 0.13, s: 0.8, l: 0.66 },
  { h: 0.35, s: 0.5, l: 0.62 },
];

export interface FishStats {
  schools: { count: number; bodyScale: number }[];
  spawnHash: number;
}

export interface Fish {
  group: THREE.Group;
  update: (dt: number) => void;
  stats: FishStats;
}

export function buildFish(seed: string, grid: ObstacleGrid): Fish {
  const rng = forkRng(seed, 'fish');
  const group = new THREE.Group();
  group.name = 'fish';

  const schoolCount = rangeInt(rng, 2, 3);
  // Deal distinct tints: seeded shuffle of the palette.
  const tints = [...FISH_TINTS];
  for (let i = tints.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [tints[i], tints[j]] = [tints[j], tints[i]];
  }

  const schools: School[] = [];
  const statsSchools: FishStats['schools'] = [];
  let spawnHash = 0;
  const fold = (x: number) => {
    spawnHash = (Math.imul(spawnHash, 31) + Math.round(x * 1e4)) | 0;
  };

  for (let i = 0; i < schoolCount; i++) {
    const t = tints[i % tints.length];
    const params: SchoolParams = {
      count: rangeInt(rng, 28, 48),
      bodyScale: range(rng, 0.15, 0.28),
      cruise: range(rng, 0.8, 1.4),
      color: new THREE.Color().setHSL(t.h, t.s, t.l),
      tailFreq: range(rng, 6, 9),
      homeBiased: i === 0, // school 0 tours the core the default camera watches
    };
    const school = new School(params, forkRng(seed, `fish-school:${i}`), grid, i);
    schools.push(school);
    group.add(school.mesh);
    statsSchools.push({ count: params.count, bodyScale: params.bodyScale });
    fold(params.count);
    fold(params.bodyScale);
    fold(params.cruise);
    for (const p of school.samplePositions()) {
      fold(p.x);
      fold(p.y);
      fold(p.z);
    }
  }

  const solitary = new Solitary(forkRng(seed, 'fish-solitary'), grid);
  group.add(solitary.mesh);

  return {
    group,
    update: (dt: number) => {
      for (const s of schools) s.update(dt);
      solitary.update(dt);
    },
    stats: { schools: statsSchools, spawnHash },
  };
}
