/**
 * Marine snow + bubble streams. WebGPU caps point primitives at 1 px, so
 * each system is ONE merged triangle mesh whose animation lives entirely in
 * the vertex stage (TSL positionNode): per-particle origin/seed ride along
 * as vertex attributes, and time does the rest. Zero CPU per frame, one
 * draw call each, works on both backends.
 *
 * Marine snow drifts along the same per-seed current azimuth the sea fans
 * face (forkRng(seed, 'current')) — the whole scene agrees about the flow.
 */

import * as THREE from 'three/webgpu';
import {
  attribute,
  cos,
  float,
  mod,
  positionLocal,
  sin,
  smoothstep,
  time,
  vec3,
} from 'three/tsl';
import { forkRng, range } from '../core/prng';

// -- Snow tunables --------------------------------------------------------
const SNOW_COUNT = 1800;
const SNOW_HALF = 28; // box half-extent in x/z (m)
const SNOW_BOTTOM = 1, SNOW_TOP = 19; // box y range (m)
const SNOW_FALL = 0.25; // base fall speed (m/s)
const SNOW_DRIFT = 0.15; // horizontal current speed (m/s)
const SNOW_SIZE = 0.012; // base particle radius (m)
// -- Bubble tunables --------------------------------------------------------
const VENT_MIN = 5, VENT_MAX = 7;
const BUBBLES_PER_VENT = 40;
const RISE_H = 14; // column height before recycling (m)
const BUBBLE_SIZE = 0.014; // base radius (m)
// ---------------------------------------------------------------------------

/** Merge `count` copies of a template geometry, attaching per-particle
 *  origin (vec3) + seed (float) to every vertex of each copy. */
function particleGeometry(
  template: THREE.BufferGeometry,
  origins: THREE.Vector3[],
  seeds: number[],
): THREE.BufferGeometry {
  const tpl = template.index ? template.toNonIndexed() : template;
  const vertsPer = tpl.attributes.position.count;
  const count = origins.length;
  const pos = new Float32Array(count * vertsPer * 3);
  const nrm = new Float32Array(count * vertsPer * 3);
  const org = new Float32Array(count * vertsPer * 3);
  const sd = new Float32Array(count * vertsPer);
  const tplPos = tpl.attributes.position.array as Float32Array;
  const tplNrm = tpl.attributes.normal.array as Float32Array;
  for (let p = 0; p < count; p++) {
    const o = origins[p];
    for (let v = 0; v < vertsPer; v++) {
      const out = (p * vertsPer + v) * 3;
      pos[out] = tplPos[v * 3];
      pos[out + 1] = tplPos[v * 3 + 1];
      pos[out + 2] = tplPos[v * 3 + 2];
      nrm[out] = tplNrm[v * 3];
      nrm[out + 1] = tplNrm[v * 3 + 1];
      nrm[out + 2] = tplNrm[v * 3 + 2];
      org[out] = o.x;
      org[out + 1] = o.y;
      org[out + 2] = o.z;
      sd[p * vertsPer + v] = seeds[p];
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('particleOrigin', new THREE.BufferAttribute(org, 3));
  g.setAttribute('particleSeed', new THREE.BufferAttribute(sd, 1));
  return g;
}

function buildSnow(seed: string): THREE.Mesh {
  const rng = forkRng(seed, 'snow');
  const azimuth = forkRng(seed, 'current')() * Math.PI * 2; // same first draw as the reef's

  const origins: THREE.Vector3[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < SNOW_COUNT; i++) {
    origins.push(
      new THREE.Vector3(
        range(rng, -SNOW_HALF, SNOW_HALF),
        range(rng, SNOW_BOTTOM, SNOW_TOP),
        range(rng, -SNOW_HALF, SNOW_HALF),
      ),
    );
    seeds.push(rng());
  }
  const geometry = particleGeometry(new THREE.TetrahedronGeometry(SNOW_SIZE), origins, seeds);

  const material = new THREE.MeshBasicNodeMaterial({
    color: 0xcfe0e8,
    transparent: true,
    depthWrite: false,
  });
  const s = attribute('particleSeed', 'float');
  const origin = attribute('particleOrigin', 'vec3');
  const tau = s.mul(Math.PI * 2);

  const fall = float(SNOW_FALL).add(s.mul(0.12));
  const yRaw = origin.y.sub(fall.mul(time)).add(sin(time.mul(0.5).add(tau)).mul(0.3));
  const height = SNOW_TOP - SNOW_BOTTOM;
  const y = float(SNOW_TOP).sub(mod(float(SNOW_TOP).sub(yRaw), height));

  const driftX = Math.cos(azimuth) * SNOW_DRIFT;
  const driftZ = Math.sin(azimuth) * SNOW_DRIFT;
  const xRaw = origin.x.add(time.mul(driftX)).add(sin(time.mul(0.3).add(tau)).mul(0.2));
  const zRaw = origin.z.add(time.mul(driftZ)).add(cos(time.mul(0.27).add(tau)).mul(0.2));
  const x = mod(xRaw.add(SNOW_HALF), SNOW_HALF * 2).sub(SNOW_HALF);
  const z = mod(zRaw.add(SNOW_HALF), SNOW_HALF * 2).sub(SNOW_HALF);

  const size = s.mul(0.9).add(0.6); // 0.6–1.5× base
  material.positionNode = vec3(x, y, z).add(positionLocal.mul(size));
  // Fade at the box's top/bottom so the wrap teleport is invisible.
  material.opacityNode = smoothstep(float(SNOW_BOTTOM), float(SNOW_BOTTOM + 2), y)
    .mul(smoothstep(float(SNOW_TOP), float(SNOW_TOP - 2), y))
    .mul(0.65);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'marine-snow';
  mesh.frustumCulled = false; // verts move in-shader; static bounds would lie
  return mesh;
}

function buildBubbles(seed: string, heightAt: (x: number, z: number) => number): THREE.Mesh {
  const rng = forkRng(seed, 'bubbles');
  const ventCount = Math.floor(range(rng, VENT_MIN, VENT_MAX + 1));

  const origins: THREE.Vector3[] = [];
  const seeds: number[] = [];
  for (let v = 0; v < ventCount; v++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 20;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const vent = new THREE.Vector3(x, heightAt(x, z) + 0.05, z);
    for (let b = 0; b < BUBBLES_PER_VENT; b++) {
      origins.push(vent.clone());
      seeds.push(rng());
    }
  }
  const geometry = particleGeometry(new THREE.IcosahedronGeometry(BUBBLE_SIZE, 0), origins, seeds);

  const material = new THREE.MeshBasicNodeMaterial({
    color: 0xd8ecf5,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
  });
  const s = attribute('particleSeed', 'float');
  const vent = attribute('particleOrigin', 'vec3');
  const tau = s.mul(Math.PI * 2);

  const speed = s.mul(0.3).add(0.45); // 0.45–0.75 m/s
  const rise = mod(time.mul(speed).add(s.mul(RISE_H)), RISE_H);
  // Helical wobble widening with altitude (bubbles shimmy as they rise).
  const wobR = rise.mul(0.02).add(0.01);
  const wobA = rise.mul(3).add(tau);
  const grow = rise.div(RISE_H).mul(0.8).add(0.6); // expand ~1.4× over the climb

  material.positionNode = vent
    .add(vec3(cos(wobA).mul(wobR), rise, sin(wobA).mul(wobR)))
    .add(positionLocal.mul(grow));
  material.opacityNode = smoothstep(float(0), float(0.5), rise)
    .mul(smoothstep(float(RISE_H), float(RISE_H - 2), rise))
    .mul(0.5);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'bubbles';
  mesh.frustumCulled = false;
  return mesh;
}

export interface Particles {
  group: THREE.Group;
  counts: { snow: number; bubbles: number };
}

export function buildParticles(seed: string, heightAt: (x: number, z: number) => number): Particles {
  const group = new THREE.Group();
  group.name = 'particles';
  const snow = buildSnow(seed);
  const bubbles = buildBubbles(seed, heightAt);
  group.add(snow, bubbles);
  const bubbleVerts = new THREE.IcosahedronGeometry(1, 0).attributes.position.count;
  return {
    group,
    counts: {
      snow: SNOW_COUNT,
      bubbles: bubbles.geometry.attributes.particleSeed.count / bubbleVerts,
    },
  };
}
