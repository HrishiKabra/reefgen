/**
 * 3D turtle for interpreting L-system strings (Prusinkiewicz-style).
 *
 * Frame convention: the turtle's heading is its local +Y axis (so an emitted
 * segment maps directly onto a +Y-aligned unit cylinder), local +X is "left"
 * and local +Z is "up" (the turtle's back). Rotations:
 *   yaw   (+/-)  about local Z
 *   pitch (&/^)  about local X
 *   roll  (/ \)  about local Y (the heading itself)
 *
 * Radius taper happens here, on turtle state, so it falls out of the walk:
 *   - every forward() multiplies radius by fTaper   (smooth along-branch taper)
 *   - every push()    multiplies radius by branchTaper (step down at branches)
 *   - floored at rTip so tips never reach zero width
 *
 * Tropism: after every forward step the heading is bent toward an attractor
 * (h' = normalize(h + e·dir)) — mode 1 bends toward world-up (light-seeking
 * staghorn leaders), mode 2 bends toward the horizontal (table plates), with
 * a faint upward component so plate rims curl slightly.
 */

import * as THREE from 'three/webgpu';
import { type Segment } from './segment';

const UP = new THREE.Vector3(0, 1, 0);
const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

export const TROPISM_NONE = 0;
export const TROPISM_UP = 1;
export const TROPISM_FLATTEN = 2;

export interface TurtleParams {
  fTaper: number; // radius multiplier per forward step
  branchTaper: number; // radius multiplier per branch push
  rTip: number; // radius floor
  upStrength: number; // tropism strength in mode UP
  flattenStrength: number; // tropism strength in mode FLATTEN
  flattenCurl: number; // upward component mixed into the FLATTEN attractor
}

interface TurtleState {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  radius: number;
  tropism: number;
}

export class Turtle3D {
  readonly segments: Segment[] = [];
  state: TurtleState;
  private stack: TurtleState[] = [];

  constructor(private params: TurtleParams, r0: number) {
    this.state = {
      position: new THREE.Vector3(),
      quaternion: new THREE.Quaternion(),
      radius: r0,
      tropism: TROPISM_NONE,
    };
  }

  heading(): THREE.Vector3 {
    return UP.clone().applyQuaternion(this.state.quaternion);
  }

  /** Emit a segment at the current pose, then advance and taper. */
  forward(length: number): void {
    const s = this.state;
    this.segments.push({
      position: s.position.clone(),
      quaternion: s.quaternion.clone(),
      length,
      radius: s.radius,
    });
    s.position.addScaledVector(this.heading(), length);
    s.radius = Math.max(this.params.rTip, s.radius * this.params.fTaper);
    this.applyTropism();
  }

  /** Rotate the frame about one of its own local axes. */
  rotate(axis: keyof typeof AXES, angle: number): void {
    const q = new THREE.Quaternion().setFromAxisAngle(AXES[axis], angle);
    this.state.quaternion.multiply(q);
  }

  scaleRadius(mul: number): void {
    this.state.radius = Math.max(this.params.rTip, this.state.radius * mul);
  }

  setTropism(mode: number): void {
    this.state.tropism = mode;
  }

  push(): void {
    const s = this.state;
    this.stack.push({
      position: s.position.clone(),
      quaternion: s.quaternion.clone(),
      radius: s.radius,
      tropism: s.tropism,
    });
    // The bracketed content is the child branch: step its radius down.
    s.radius = Math.max(this.params.rTip, s.radius * this.params.branchTaper);
  }

  pop(): void {
    const prev = this.stack.pop();
    if (!prev) throw new Error('Turtle3D: unbalanced ] in L-system output');
    this.state = prev;
  }

  /** Bend the heading toward the active attractor: h' = normalize(h + e·dir). */
  private applyTropism(): void {
    const mode = this.state.tropism;
    if (mode === TROPISM_NONE) return;

    const h = this.heading();
    let dir: THREE.Vector3;
    let e: number;
    if (mode === TROPISM_UP) {
      dir = UP;
      e = this.params.upStrength;
    } else {
      // Attractor = the heading's horizontal projection (plus a faint upward
      // curl), which pulls plate spokes flat without choosing a fixed compass
      // direction for them.
      dir = new THREE.Vector3(h.x, this.params.flattenCurl, h.z);
      if (dir.lengthSq() < 1e-6) return; // heading is vertical: nothing to flatten toward
      dir.normalize();
      e = this.params.flattenStrength;
    }

    const target = h.clone().addScaledVector(dir, e).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(h, target);
    this.state.quaternion.premultiply(delta);
  }
}
