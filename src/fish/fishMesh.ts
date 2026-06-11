/**
 * Procedural fish: two laterally-flattened cones (nose + tail halves) and a
 * thin triangular tail fin, ~70 tris, forward = +Z, length 1 local unit
 * (instance scale = body length in metres).
 *
 * Tail wiggle runs in the vertex stage (TSL): lateral sine whose amplitude
 * ramps toward the tail, phase per fish via hash(instanceIndex), travelling
 * along the body (z term) so it reads as swimming, not metronome ticking.
 */

import * as THREE from 'three/webgpu';
import { float, hash, instanceIndex, positionLocal, sin, smoothstep, time, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let sharedGeometry: THREE.BufferGeometry | null = null;

export function fishGeometry(): THREE.BufferGeometry {
  if (sharedGeometry) return sharedGeometry;

  const nose = new THREE.ConeGeometry(0.12, 0.4, 6);
  nose.rotateX(Math.PI / 2); // apex +Z
  nose.translate(0, 0, 0.2);
  const rear = new THREE.ConeGeometry(0.12, 0.55, 6);
  rear.rotateX(-Math.PI / 2); // apex -Z
  rear.translate(0, 0, -0.275);
  nose.deleteAttribute('uv');
  rear.deleteAttribute('uv');

  // Tail fin: a vertical triangle off the tail tip (DoubleSide material).
  const fin = new THREE.BufferGeometry();
  fin.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [0, 0, -0.5, 0, 0.16, -0.82, 0, -0.16, -0.82],
      3,
    ),
  );
  fin.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));

  const merged = mergeGeometries([nose.toNonIndexed(), rear.toNonIndexed(), fin], false)!;
  merged.scale(0.45, 1, 1); // flatten laterally
  sharedGeometry = merged;
  return merged;
}

/** Standard node material with the tail-wiggle vertex offset. */
export function fishMaterial(tailFreq: number): THREE.MeshStandardNodeMaterial {
  const material = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff, // per-instance colors multiply in
    roughness: 0.45,
    metalness: 0.1, // slight sheen — fish scales
    side: THREE.DoubleSide, // the fin is a single triangle
  });
  const phase = hash(instanceIndex).mul(Math.PI * 2);
  // 0 at the head, 1 toward the tail (z runs +0.4 nose → -0.82 fin tip).
  const tailness = smoothstep(float(-0.6), float(0.1), positionLocal.z).oneMinus();
  const wiggle = sin(time.mul(tailFreq).add(phase).add(positionLocal.z.mul(3.0)))
    .mul(tailness.mul(tailness))
    .mul(0.14);
  material.positionNode = positionLocal.add(vec3(wiggle, 0, 0));
  return material;
}

/** InstancedMesh for a school (or the solitary, count = 1). */
export function makeFishMesh(count: number, tailFreq: number, name: string): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(fishGeometry(), fishMaterial(tailFreq), count);
  mesh.name = name;
  mesh.frustumCulled = false; // fish roam; instance bounds aren't tracked
  return mesh;
}
