/**
 * Per-colony LOD for the segment species (staghorn, table, seafan — ~97% of
 * coral triangles). Colonies share one InstancedMesh per species, so LOD =
 * repacking the instance buffer by colony block:
 *
 *   - NEAR colonies (<25 m): their full segment blocks are packed into the
 *     front of the detail mesh's buffers; mesh.count = packed instances.
 *   - FAR colonies (>28 m): one 20-tri tinted ellipsoid each in a proxy
 *     mesh. Beyond 25 m the exponential fog has eaten ~65% of contrast, so
 *     a palette-toned blob reads as "a coral over there".
 *   - The 25–28 m band is hysteresis: a colony keeps its current state, so
 *     orbiting the boundary never thrashes repacks or pops.
 *
 * Repacks are TypedArray.set block copies and run only when membership
 * changes; the distance scan itself runs only when the camera has moved
 * >0.5 m. Bleaching lives here too (colors are owned by the packer):
 * colony color blocks lerp pristine → bone-white, then a repack pushes them
 * to whichever mesh currently displays the colony.
 */

import * as THREE from 'three/webgpu';
import { BLEACH_COLOR } from './palette';

const NEAR_DIST = 25; // full detail inside this
const FAR_DIST = 28; // proxy outside this; in between = hysteresis
const CAM_EPSILON_SQ = 0.25; // re-scan when camera moved > 0.5 m

export interface ColonyBlock {
  /** Colony base, world space (distance checks). */
  position: THREE.Vector3;
  /** 16 floats per segment instance. */
  matrices: Float32Array;
  /** 3 floats per segment instance — as authored (pristine). */
  pristine: Float32Array;
  /** Proxy ellipsoid world transform (16 floats). */
  proxyMatrix: Float32Array;
  /** Colony palette tone (proxy color). */
  tone: THREE.Color;
}

export class LodManager {
  readonly nearMesh: THREE.InstancedMesh;
  readonly proxyMesh: THREE.InstancedMesh;

  private blocks: ColonyBlock[];
  /** Bleach-applied copy of each block's colors (what actually gets packed). */
  private current: Float32Array[];
  private near: boolean[];
  private camPrev = new THREE.Vector3(Infinity, Infinity, Infinity);
  private susceptibility: number;

  constructor(
    name: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    proxyGeometry: THREE.BufferGeometry,
    proxyMaterial: THREE.Material,
    blocks: ColonyBlock[],
    susceptibility: number,
  ) {
    this.blocks = blocks;
    this.susceptibility = susceptibility;
    this.current = blocks.map((b) => new Float32Array(b.pristine));
    this.near = blocks.map(() => true); // start full-detail; first update() corrects

    const total = blocks.reduce((n, b) => n + b.matrices.length / 16, 0);
    this.nearMesh = new THREE.InstancedMesh(geometry, material, total);
    this.nearMesh.name = `coral-${name}`;
    this.nearMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(total * 3), 3);
    this.nearMesh.frustumCulled = false;

    this.proxyMesh = new THREE.InstancedMesh(proxyGeometry, proxyMaterial, blocks.length);
    this.proxyMesh.name = `coral-${name}-proxy`;
    this.proxyMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(blocks.length * 3),
      3,
    );
    this.proxyMesh.frustumCulled = false;

    this.repack();
  }

  /** Distance scan + repack when colony membership changes. */
  update(cameraPos: THREE.Vector3): void {
    if (cameraPos.distanceToSquared(this.camPrev) < CAM_EPSILON_SQ) return;
    this.camPrev.copy(cameraPos);

    let changed = false;
    for (let i = 0; i < this.blocks.length; i++) {
      const d = cameraPos.distanceTo(this.blocks[i].position);
      if (this.near[i] && d > FAR_DIST) {
        this.near[i] = false;
        changed = true;
      } else if (!this.near[i] && d < NEAR_DIST) {
        this.near[i] = true;
        changed = true;
      }
    }
    if (changed) this.repack();
  }

  /** 0 = pristine, 1 = fully bleached (scaled by species susceptibility). */
  setBleaching(t: number): void {
    const k = THREE.MathUtils.clamp(t, 0, 1) * this.susceptibility;
    for (let i = 0; i < this.blocks.length; i++) {
      const src = this.blocks[i].pristine;
      const dst = this.current[i];
      for (let j = 0; j < src.length; j += 3) {
        dst[j] = src[j] + (BLEACH_COLOR.r - src[j]) * k;
        dst[j + 1] = src[j + 1] + (BLEACH_COLOR.g - src[j + 1]) * k;
        dst[j + 2] = src[j + 2] + (BLEACH_COLOR.b - src[j + 2]) * k;
      }
    }
    this.repack();
  }

  /** How many colonies are currently full-detail vs proxy (for audits). */
  split(): { near: number; far: number } {
    const near = this.near.filter(Boolean).length;
    return { near, far: this.near.length - near };
  }

  private repack(): void {
    const mArr = this.nearMesh.instanceMatrix.array as Float32Array;
    const cArr = this.nearMesh.instanceColor!.array as Float32Array;
    const pmArr = this.proxyMesh.instanceMatrix.array as Float32Array;
    const pcArr = this.proxyMesh.instanceColor!.array as Float32Array;

    let o = 0; // near instance write cursor
    let p = 0; // proxy write cursor
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      if (this.near[i]) {
        mArr.set(b.matrices, o * 16);
        cArr.set(this.current[i], o * 3);
        o += b.matrices.length / 16;
      } else {
        pmArr.set(b.proxyMatrix, p * 16);
        // Proxy color = the block's first instance color (bleach-applied) —
        // close enough to the colony tone, and free.
        pcArr[p * 3] = this.current[i][0];
        pcArr[p * 3 + 1] = this.current[i][1];
        pcArr[p * 3 + 2] = this.current[i][2];
        p++;
      }
    }
    this.nearMesh.count = o;
    this.proxyMesh.count = p;
    this.nearMesh.instanceMatrix.needsUpdate = true;
    this.nearMesh.instanceColor!.needsUpdate = true;
    this.proxyMesh.instanceMatrix.needsUpdate = true;
    this.proxyMesh.instanceColor!.needsUpdate = true;
  }
}
