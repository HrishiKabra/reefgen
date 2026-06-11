/**
 * Boid school — classic Reynolds rules (separation / alignment / cohesion)
 * within the school only, plus a drifting wander target that tours the reef,
 * soft containment (radial spring, ceiling), and coral avoidance via three
 * O(1) ObstacleGrid probes per fish (under self + 0.4 s and 1.0 s ahead).
 *
 * Runs on the CPU (~150 fish total is a few thousand distance checks per
 * frame); rendering is GPU-instanced — update() writes one matrix per fish.
 */

import * as THREE from 'three/webgpu';
import { type Rng, range } from '../core/prng';
import { type ObstacleGrid } from '../scene/obstacles';
import { makeFishMesh } from './fishMesh';

// -- Tunables -----------------------------------------------------------
const SEP_R = 0.5, ALI_R = 1.5, COH_R = 2.2; // rule radii (m)
const W_SEP = 1.8, W_ALI = 0.6, W_COH = 0.5, W_WANDER = 0.45;
const W_AVOID = 2.5; // obstacle push
const MAX_FORCE = 4.0; // m/s²
const CEILING = 15, HOME_R = 24; // soft bounds
const PROBE_T1 = 0.4, PROBE_T2 = 1.0; // look-ahead times (s)
const WANDER_MIN = 6, WANDER_MAX = 10; // seconds between goal re-picks
// ------------------------------------------------------------------------

export interface SchoolParams {
  count: number;
  bodyScale: number; // fish length (m)
  cruise: number; // m/s
  color: THREE.Color;
  tailFreq: number;
  /** Keep this school touring the reef core, where the default camera looks. */
  homeBiased?: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);

export class School {
  readonly mesh: THREE.InstancedMesh;
  private pos: THREE.Vector3[] = [];
  private vel: THREE.Vector3[] = [];
  private wander = new THREE.Vector3();
  private wanderTimer = 0;

  // Scratch (allocated once; update() is per-frame).
  private acc = new THREE.Vector3();
  private steer = new THREE.Vector3();
  private diff = new THREE.Vector3();
  private probe = new THREE.Vector3();
  private mat = new THREE.Matrix4();
  private look = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private scl = new THREE.Vector3();

  constructor(
    private params: SchoolParams,
    private rng: Rng,
    private grid: ObstacleGrid,
    index: number,
  ) {
    // Seeded spawn: a loose ball at a safe height somewhere over the reef.
    const a = rng() * Math.PI * 2;
    const r = range(rng, 5, 15);
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const cy = grid.clearanceAt(cx, cz) + range(rng, 1.5, 4);
    for (let i = 0; i < params.count; i++) {
      this.pos.push(
        new THREE.Vector3(
          cx + range(rng, -1.5, 1.5),
          Math.max(cy + range(rng, -1, 1), grid.clearanceAt(cx, cz) + 0.5),
          cz + range(rng, -1.5, 1.5),
        ),
      );
      const heading = new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.3, rng() - 0.5)
        .normalize()
        .multiplyScalar(params.cruise);
      this.vel.push(heading);
    }
    this.pickWanderTarget();

    this.mesh = makeFishMesh(params.count, params.tailFreq, `fish-school-${index}`);
    const c = new THREE.Color();
    for (let i = 0; i < params.count; i++) {
      c.copy(params.color).offsetHSL(range(rng, -0.02, 0.02), 0, range(rng, -0.08, 0.08));
      this.mesh.setColorAt(i, c);
    }
    this.mesh.instanceColor!.needsUpdate = true;
    this.writeMatrices(); // valid pose before the first update()
  }

  private pickWanderTarget(): void {
    const a = this.rng() * Math.PI * 2;
    const r = range(this.rng, 4, 18) * (this.params.homeBiased ? 0.45 : 1);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Stay low over the reef — reef fish school just above the coral tops.
    const floor = this.grid.clearanceAt(x, z);
    this.wander.set(x, range(this.rng, floor + 1.0, floor + 4.5), z);
    this.wanderTimer = range(this.rng, WANDER_MIN, WANDER_MAX);
  }

  update(dt: number): void {
    const { pos, vel, acc, steer, diff, probe } = this;
    const n = pos.length;
    const cruise = this.params.cruise;

    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0) this.pickWanderTarget();

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const v = vel[i];
      acc.set(0, 0, 0);

      // --- Reynolds rules over schoolmates ---
      let sepN = 0, aliN = 0, cohN = 0;
      const sep = steer.set(0, 0, 0); // reuse scratch for separation sum
      let aliX = 0, aliY = 0, aliZ = 0;
      let cohX = 0, cohY = 0, cohZ = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        diff.subVectors(p, pos[j]);
        const d2 = diff.lengthSq();
        if (d2 < SEP_R * SEP_R && d2 > 1e-6) {
          sep.addScaledVector(diff, 1 / d2); // inverse-square push apart
          sepN++;
        }
        if (d2 < ALI_R * ALI_R) {
          aliX += vel[j].x; aliY += vel[j].y; aliZ += vel[j].z;
          aliN++;
        }
        if (d2 < COH_R * COH_R) {
          cohX += pos[j].x; cohY += pos[j].y; cohZ += pos[j].z;
          cohN++;
        }
      }
      if (sepN > 0) acc.addScaledVector(sep, W_SEP);
      if (aliN > 0) {
        diff.set(aliX / aliN, aliY / aliN, aliZ / aliN).sub(v);
        acc.addScaledVector(diff, W_ALI);
      }
      if (cohN > 0) {
        diff.set(cohX / cohN, cohY / cohN, cohZ / cohN).sub(p);
        acc.addScaledVector(diff, W_COH);
      }

      // --- Wander: drift toward the school's touring goal ---
      diff.subVectors(this.wander, p);
      acc.addScaledVector(diff.normalize(), W_WANDER * cruise);

      // --- Containment ---
      const radial = Math.hypot(p.x, p.z);
      if (radial > HOME_R) {
        acc.x -= (p.x / radial) * (radial - HOME_R);
        acc.z -= (p.z / radial) * (radial - HOME_R);
      }
      if (p.y > CEILING) acc.y -= (p.y - CEILING) * 1.5;

      // --- Coral avoidance: self + two look-ahead probes against the grid ---
      this.avoid(p, acc, 1.5);
      probe.copy(p).addScaledVector(v, PROBE_T1);
      this.avoid(probe, acc, 1.0);
      probe.copy(p).addScaledVector(v, PROBE_T2);
      this.avoid(probe, acc, 0.5);

      // --- Integrate ---
      acc.clampLength(0, MAX_FORCE);
      v.addScaledVector(acc, dt);
      const speed = v.length();
      const lo = cruise * 0.6, hi = cruise * 1.6;
      if (speed < lo) v.multiplyScalar(lo / speed);
      else if (speed > hi) v.multiplyScalar(hi / speed);
      p.addScaledVector(v, dt);
    }

    this.writeMatrices();
  }

  /** Push up-and-away if a probe point is below the clearance floor. */
  private avoid(at: THREE.Vector3, acc: THREE.Vector3, weight: number): void {
    const floor = this.grid.clearanceAt(at.x, at.z);
    if (at.y < floor) {
      const depth = floor - at.y;
      acc.y += W_AVOID * weight * (depth + 0.5);
      const g = this.grid.gradientAt(at.x, at.z);
      acc.x -= g.x * W_AVOID * weight;
      acc.z -= g.z * W_AVOID * weight;
    }
  }

  private writeMatrices(): void {
    const s = this.params.bodyScale;
    this.scl.set(s, s, s);
    for (let i = 0; i < this.pos.length; i++) {
      const v = this.vel[i];
      if (v.lengthSq() > 1e-8) {
        // +Z toward heading (Matrix4.lookAt builds Z = eye − target).
        this.probe.copy(this.pos[i]).add(v);
        this.look.lookAt(this.probe, this.pos[i], UP);
        this.quat.setFromRotationMatrix(this.look);
      }
      this.mat.compose(this.pos[i], this.quat, this.scl);
      this.mesh.setMatrixAt(i, this.mat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Positions snapshot (verification: avoidance audits). */
  samplePositions(): THREE.Vector3[] {
    return this.pos.map((p) => p.clone());
  }
}
