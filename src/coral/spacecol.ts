/**
 * Space colonization (Runions et al.) — grows a branching network toward a
 * cloud of attractor points. Used for sea fans / gorgonians, where the
 * attractor cloud is a curled vertical sheet.
 *
 * Algorithm per iteration:
 *   1. every live attractor finds its nearest node; if within the KILL
 *      distance it dies (a branch reached it), else if within the INFLUENCE
 *      distance it votes for that node;
 *   2. every node with votes grows one child node STEP metres toward the
 *      normalized mean of its attractor directions.
 * Stops when attractors are exhausted/unreachable or at maxIterations.
 *
 * The parameter *ratios* shape the result: kill ≈ step and influence ≈ 4·kill
 * give the dense reticulate lattice real gorgonians have. Influence too large
 * → sparse Y-shapes; kill too small → the loop stalls chasing attractors it
 * can never quite consume.
 *
 * Planarity: in addition to the attractors living in a (curled) sheet, each
 * growth direction's plane-normal component is damped before normalizing, so
 * the lattice can follow the sheet's curl but can't wander off it.
 *
 * Radii: pipe model (Murray's law, n = 2) — leaves get rTip and a parent's
 * cross-section equals the sum of its children's, walked once post-order.
 */

import * as THREE from 'three/webgpu';
import { type Rng } from '../core/prng';
import { type Segment } from './segment';

export interface SpaceColParams {
  influence: number; // dI (m)
  kill: number; // dK (m)
  step: number; // node spacing (m)
  maxIterations: number;
  planeNormal: THREE.Vector3; // unit normal of the growth sheet
  planarDamp: number; // multiplier on the out-of-plane growth component (0..1)
  rTip: number; // leaf radius (m)
  rMax: number; // radius cap at the holdfast (m)
}

const UP = new THREE.Vector3(0, 1, 0);

export function spaceColonize(
  attractors: THREE.Vector3[],
  stem: THREE.Vector3[], // initial node chain, base first
  params: SpaceColParams,
  rng: Rng,
): Segment[] {
  const positions: THREE.Vector3[] = stem.map((p) => p.clone());
  const parents: number[] = stem.map((_, i) => i - 1);
  let live = attractors.slice();

  const kill2 = params.kill * params.kill;
  const infl2 = params.influence * params.influence;

  for (let iter = 0; iter < params.maxIterations && live.length > 0; iter++) {
    // 1. attractors vote for their nearest node (or die).
    const votes = new Map<number, THREE.Vector3>();
    const dead: boolean[] = new Array(live.length).fill(false);
    let killed = false;
    for (let ai = 0; ai < live.length; ai++) {
      const a = live[ai];
      let best = -1;
      let bestD = Infinity;
      for (let ni = 0; ni < positions.length; ni++) {
        const d = a.distanceToSquared(positions[ni]);
        if (d < bestD) {
          bestD = d;
          best = ni;
        }
      }
      if (bestD < kill2) {
        dead[ai] = true;
        killed = true;
        continue;
      }
      if (bestD < infl2) {
        const dir = a.clone().sub(positions[best]).normalize();
        const v = votes.get(best);
        if (v) v.add(dir);
        else votes.set(best, dir);
      }
    }
    if (votes.size === 0 && !killed) break; // remaining attractors unreachable

    // 2. grow one child per voted node (Map preserves insertion order → deterministic).
    for (const [ni, sum] of votes) {
      // Damp the out-of-plane component so the lattice stays in the sheet.
      const outOfPlane = sum.dot(params.planeNormal);
      sum.addScaledVector(params.planeNormal, -outOfPlane * (1 - params.planarDamp));
      if (sum.lengthSq() < 1e-8) {
        // Opposing attractors cancelled out — nudge randomly to break the tie.
        sum.set(rng() - 0.5, rng() - 0.5, rng() - 0.5);
      }
      sum.normalize();
      positions.push(positions[ni].clone().addScaledVector(sum, params.step));
      parents.push(ni);
    }

    if (killed) live = live.filter((_, i) => !dead[i]);
  }

  // Pipe-model radii: children were always appended after their parents, so a
  // single reverse walk accumulates leaf→root.
  const radiusSq = new Float64Array(positions.length);
  for (let i = positions.length - 1; i > 0; i--) {
    if (radiusSq[i] === 0) radiusSq[i] = params.rTip * params.rTip; // leaf
    radiusSq[parents[i]] += radiusSq[i];
  }

  // Each parent→child edge becomes one segment (radius = the child's, slight
  // length overlap so joints don't gap at sharp angles).
  const segments: Segment[] = [];
  const dir = new THREE.Vector3();
  for (let i = 1; i < positions.length; i++) {
    const from = positions[parents[i]];
    dir.subVectors(positions[i], from);
    const length = dir.length();
    if (length < 1e-6) continue;
    dir.divideScalar(length);
    segments.push({
      position: from.clone(),
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, dir),
      length: length * 1.12,
      radius: Math.min(params.rMax, Math.sqrt(radiusSq[i])),
    });
  }
  return segments;
}
