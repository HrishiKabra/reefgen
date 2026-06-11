/**
 * God rays — geometric light-shaft approximation, not post-process.
 * (Post-process radial scattering needs the sun on screen; ours is overhead
 * while the camera looks down-reef, and it would cost a render-target chain
 * on both backends. CLAUDE.md explicitly blesses the cone approximation.)
 *
 * A dozen seeded, open-ended cones aligned to the sun direction, additive at
 * very low opacity, fading to nothing at their bottom edge, each pulsing
 * slowly out of phase so the light volume feels alive. One InstancedMesh.
 */

import * as THREE from 'three/webgpu';
import { abs, float, hash, instanceIndex, normalView, pow, sin, smoothstep, time, uv } from 'three/tsl';
import { forkRng, range, rangeInt } from '../core/prng';
import { SUN_DIRECTION } from './lighting';

// -- Tunables -----------------------------------------------------------
const SHAFT_MIN = 10, SHAFT_MAX = 14;
const TOP_Y = 22, BOTTOM_Y = 4; // shaft extent (m)
const R_TOP = 0.4, R_BOTTOM = 2.5; // spread downward
const SCATTER_R = 24; // shaft positions over the reef (m)
const BASE_OPACITY = 0.04;
// ------------------------------------------------------------------------

export function buildGodRays(seed: string): THREE.InstancedMesh {
  const rng = forkRng(seed, 'godrays');
  const count = rangeInt(rng, SHAFT_MIN, SHAFT_MAX);

  const height = TOP_Y - BOTTOM_Y;
  const geometry = new THREE.CylinderGeometry(R_TOP, R_BOTTOM, height, 12, 1, true);
  geometry.translate(0, height / 2, 0); // base at local origin

  const material = new THREE.MeshBasicNodeMaterial({
    color: 0xbfe8ff,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false, // fog would double-dim the additive term
  });
  // uv.y: 0 at the (wide) bottom → 1 at the top. Strong up high where the
  // water is clear, gone before the shaft visibly ends mid-water.
  const vertical = smoothstep(float(0.05), float(0.65), uv().y);
  const pulse = sin(time.mul(0.2).add(hash(instanceIndex).mul(Math.PI * 2)))
    .mul(0.3)
    .add(0.7);
  // Fade fragments whose surface turns edge-on to the camera — kills the
  // hard cone-silhouette rims, leaving a soft volumetric core.
  const edgeSoft = pow(abs(normalView.z), 1.6);
  material.opacityNode = vertical.mul(pulse).mul(edgeSoft).mul(BASE_OPACITY);

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = 'god-rays';
  mesh.frustumCulled = false; // instance bounds aren't tracked
  mesh.renderOrder = 10; // after everything opaque and the particles

  // Shafts tilt along the sun direction, scattered over the reef.
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), SUN_DIRECTION);
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * SCATTER_R;
    pos.set(Math.cos(a) * r, BOTTOM_Y, Math.sin(a) * r);
    const width = range(rng, 0.7, 1.4); // per-shaft girth variety
    scl.set(width, 1, width);
    mesh.setMatrixAt(i, matrix.compose(pos, quat, scl));
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
