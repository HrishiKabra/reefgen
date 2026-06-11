/**
 * Soft corals / anemones — clusters of tapered tubes that sway in the
 * vertex shader (TSL positionNode), cheap and lively.
 *
 * Sway runs in LOCAL space before the instance matrix, so the lateral
 * amplitude is expressed in tube-radius units — thicker tubes sway further
 * in absolute terms, which reads naturally. Two sine terms at different
 * frequencies (plus a per-instance phase from hash(instanceIndex)) keep the
 * motion from looking metronomic.
 */

import * as THREE from 'three/webgpu';
import { hash, instanceIndex, positionLocal, sin, time, vec3 } from 'three/tsl';
import { type Rng, range, rangeInt } from '../../core/prng';
import { causticEmissive } from '../../scene/caustics';

// -- Tunables -----------------------------------------------------------
const TUBES_MIN = 6, TUBES_MAX = 14; // tubes per colony
const CLUSTER_RADIUS = 0.4; // scatter disc (m)
const HEIGHT_MIN = 0.15, HEIGHT_MAX = 0.45; // tube height (m)
const RADIUS_MIN = 0.02, RADIUS_MAX = 0.045; // tube base radius (m)
const LEAN_MAX = 20; // max lean off vertical (deg)
const SWAY_AMP = 1.2; // lateral amplitude in tube-radius units
const SWAY_SPEED = 0.8;
// ------------------------------------------------------------------------

/** Shared tube: base radius 1 (so instance X/Z scale IS the tube radius),
 *  tapering to 0.7 at the tip, 6 height segments so bending is smooth. */
export function makeTubeGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.7, 1, 1, 7, 6);
  g.translate(0, 0.5, 0);
  return g;
}

/** Node material whose vertex stage sways tube tips; instance colors multiply in. */
export function makeSwayMaterial(seed: string): THREE.MeshStandardNodeMaterial {
  const material = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.0,
  });
  material.emissiveNode = causticEmissive(seed, 0.12);

  const phaseA = hash(instanceIndex).mul(Math.PI * 2);
  const phaseB = hash(instanceIndex.add(7919)).mul(Math.PI * 2);
  // Weight by local height² — bases stay anchored, tips travel.
  const weight = positionLocal.y.mul(positionLocal.y);
  const swayX = sin(time.mul(SWAY_SPEED).add(phaseA))
    .mul(0.7)
    .add(sin(time.mul(SWAY_SPEED * 2.3).add(phaseB)).mul(0.3))
    .mul(SWAY_AMP);
  const swayZ = sin(time.mul(SWAY_SPEED * 0.7).add(phaseB))
    .mul(0.7)
    .add(sin(time.mul(SWAY_SPEED * 1.9).add(phaseA)).mul(0.3))
    .mul(SWAY_AMP);
  material.positionNode = positionLocal.add(vec3(swayX, 0, swayZ).mul(weight));

  return material;
}

export interface TubeInstance {
  position: THREE.Vector3; // colony-local base
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3; // (radius, height, radius)
}

/** One colony = a loose disc of leaning tubes. */
export function growSoftCluster(rng: Rng): TubeInstance[] {
  const count = rangeInt(rng, TUBES_MIN, TUBES_MAX);
  const tubes: TubeInstance[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const r = CLUSTER_RADIUS * Math.sqrt(rng());
    const a = rng() * Math.PI * 2;
    const leanAxis = new THREE.Vector3(Math.cos(rng() * Math.PI * 2), 0, Math.sin(rng() * Math.PI * 2));
    const lean = new THREE.Quaternion().setFromAxisAngle(
      leanAxis,
      range(rng, 0, THREE.MathUtils.degToRad(LEAN_MAX)),
    );
    const radius = range(rng, RADIUS_MIN, RADIUS_MAX);
    tubes.push({
      position: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r),
      quaternion: lean.multiply(new THREE.Quaternion().setFromAxisAngle(up, rng() * Math.PI * 2)),
      scale: new THREE.Vector3(radius, range(rng, HEIGHT_MIN, HEIGHT_MAX), radius),
    });
  }
  return tubes;
}
