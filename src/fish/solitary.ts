/**
 * The solitary patroller — one larger fish on a seeded closed Catmull-Rom
 * loop around the reef. Waypoints are lifted above the obstacle grid's
 * clearance floor at bake time, so the path itself is collision-free; the
 * fish just follows it at constant speed with a look-ahead for orientation.
 */

import * as THREE from 'three/webgpu';
import { type Rng, range } from '../core/prng';
import { type ObstacleGrid } from '../scene/obstacles';
import { makeFishMesh } from './fishMesh';

const WAYPOINTS = 7;
const SPEED = 1.0; // m/s along the loop
const BODY = 0.85; // body length (m) — ~3.5× a school fish
const LOOK_AHEAD = 0.015; // curve-parameter lead for orientation

const UP = new THREE.Vector3(0, 1, 0);

export class Solitary {
  readonly mesh: THREE.InstancedMesh;
  private curve: THREE.CatmullRomCurve3;
  private u: number;
  private length: number;
  private mat = new THREE.Matrix4();
  private look = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private scl = new THREE.Vector3(BODY, BODY, BODY);

  constructor(rng: Rng, grid: ObstacleGrid) {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < WAYPOINTS; i++) {
      const a = (i / WAYPOINTS) * Math.PI * 2 + range(rng, -0.3, 0.3);
      const r = range(rng, 8, 18);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = Math.max(range(rng, 3, 9), grid.clearanceAt(x, z) + 1);
      points.push(new THREE.Vector3(x, y, z));
    }
    this.curve = new THREE.CatmullRomCurve3(points, true, 'centripetal');
    this.length = this.curve.getLength();
    this.u = rng(); // seeded starting point on the loop

    this.mesh = makeFishMesh(1, 4.0, 'fish-solitary'); // slower tail beat — big fish
    this.mesh.setColorAt(0, new THREE.Color().setHSL(0.58, 0.15, 0.35)); // dark trevally
    this.mesh.instanceColor!.needsUpdate = true;
    this.place();
  }

  update(dt: number): void {
    this.u = (this.u + (dt * SPEED) / this.length) % 1;
    this.place();
  }

  private place(): void {
    const p = this.curve.getPointAt(this.u);
    const ahead = this.curve.getPointAt((this.u + LOOK_AHEAD) % 1);
    // Same convention as the schools: Matrix4.lookAt(eye=ahead, target=p)
    // builds Z = ahead − p, i.e. +Z points along travel.
    this.look.lookAt(ahead, p, UP);
    this.quat.setFromRotationMatrix(this.look);
    this.mat.compose(p, this.quat, this.scl);
    this.mesh.setMatrixAt(0, this.mat);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
