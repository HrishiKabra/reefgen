/**
 * Reef assembly. Three bake paths, all GPU-instanced with per-instance
 * palette colors:
 *   - segment species (staghorn, table, seafan): one shared tapered unit
 *     cylinder, one InstancedMesh per species;
 *   - massive corals: a few pre-displaced dome variants, one InstancedMesh
 *     per variant;
 *   - soft corals: one InstancedMesh of tapered tubes with a TSL vertex-sway
 *     material.
 *
 * Bleaching: every mesh's pristine instance colors are kept; setBleaching(t)
 * lerps them toward bone-white scaled by per-species susceptibility — a CPU
 * pass over ~17k colors, sub-millisecond, no rebuild. (M5 wires the slider.)
 */

import * as THREE from 'three/webgpu';
import { forkRng, range, rangeInt } from '../core/prng';
import { causticEmissive } from '../scene/caustics';
import { type GrowContext, type SpeciesDef, type SpeciesName } from './colony';
import { type ColonyBlock, LodManager } from './lod';
import { scatterColonies, type Placement } from './placement';
import { BLEACH_COLOR, PALETTES, colonyTone, instanceColor } from './palette';
import { STAGHORN } from './species/staghorn';
import { TABLE } from './species/table';
import { SEAFAN } from './species/seafan';
import { VARIANT_COUNT, buildMassiveVariants } from './species/massive';
import { growSoftCluster, makeSwayMaterial, makeTubeGeometry } from './species/soft';

const SEGMENT_SPECIES: SpeciesDef[] = [STAGHORN, TABLE, SEAFAN];

// Massive-instance scale range (unit dome → world metres).
const MASSIVE_SCALE_MIN = 0.3, MASSIVE_SCALE_MAX = 1.1;
const MASSIVE_SINK = 0.15; // fraction of height buried in the sand

export interface ReefStats {
  colonies: number;
  instances: Record<string, number>;
  drawCalls: number;
}

export interface Reef {
  group: THREE.Group;
  stats: ReefStats;
  /** A good spot to point the camera at: the colony nearest the reef's centre of mass. */
  focus: THREE.Vector3;
  /** 0 = pristine, 1 = fully bleached (per-species susceptibility applies). */
  setBleaching: (t: number) => void;
  /** Colony placements — consumed by the fish ObstacleGrid. */
  placements: Placement[];
  /** Per-colony LOD: call once per frame with the camera position. */
  updateLod: (cameraPos: THREE.Vector3) => void;
  /** Current near/far colony split per segment species (audits). */
  lodSplit: () => Record<string, { near: number; far: number }>;
}

interface Bleachable {
  mesh: THREE.InstancedMesh;
  pristine: Float32Array;
  susceptibility: number;
}

function makeCoralMaterial(seed: string): THREE.MeshStandardNodeMaterial {
  // White base — per-instance colors multiply in (node materials do this
  // automatically for InstancedMesh.setColorAt).
  const material = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
  material.emissiveNode = causticEmissive(seed, 0.16); // coral tops catch dappled light
  return material;
}

export function buildReef(seed: string, heightAt: (x: number, z: number) => number): Reef {
  const placements = scatterColonies(seed, heightAt);
  const ctx: GrowContext = { currentAzimuth: forkRng(seed, 'current')() * Math.PI * 2 };

  const group = new THREE.Group();
  group.name = 'reef';
  const stats: ReefStats = { colonies: placements.length, instances: {}, drawCalls: 0 };
  const bleachables: Bleachable[] = [];

  const byKind = (name: SpeciesName) => placements.filter((p) => p.species === name);
  const colonyRng = (pl: Placement) => forkRng(seed, `coral:${pl.species}:${pl.index}`);

  // Scratch
  const matrix = new THREE.Matrix4();
  const worldPos = new THREE.Vector3();
  const worldQuat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  const finishMesh = (
    mesh: THREE.InstancedMesh,
    name: string,
    susceptibility: number,
  ): void => {
    mesh.name = name;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    bleachables.push({
      mesh,
      pristine: new Float32Array(mesh.instanceColor!.array),
      susceptibility,
    });
    group.add(mesh);
    stats.drawCalls++;
  };

  // ---- Segment species: shared tapered unit cylinder, per-colony LOD ------
  const segmentGeometry = new THREE.CylinderGeometry(0.8, 1, 1, 6);
  segmentGeometry.translate(0, 0.5, 0);

  // Far-colony proxy: one squashed 20-tri icosphere per colony, scaled to a
  // species-typical bounding ellipsoid (h = height, r = radius, metres).
  const PROXY_DIMS: Record<string, { h: number; r: number }> = {
    staghorn: { h: 1.2, r: 0.8 },
    table: { h: 0.7, r: 1.4 },
    seafan: { h: 1.0, r: 0.5 },
  };
  const proxyGeometry = new THREE.IcosahedronGeometry(1, 0);
  const proxyMaterial = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });

  const managers: LodManager[] = [];
  for (const species of SEGMENT_SPECIES) {
    const blocks: ColonyBlock[] = [];
    let total = 0;
    for (const pl of byKind(species.name)) {
      const rng = colonyRng(pl);
      const segments = species.grow(rng, ctx);
      const tone = colonyTone(species.name, rng);
      const matrices = new Float32Array(segments.length * 16);
      const pristine = new Float32Array(segments.length * 3);
      segments.forEach((seg, i) => {
        worldPos.copy(seg.position).applyQuaternion(pl.quaternion).add(pl.position);
        worldQuat.copy(pl.quaternion).multiply(seg.quaternion);
        scale.set(seg.radius, seg.length, seg.radius);
        matrix.compose(worldPos, worldQuat, scale).toArray(matrices, i * 16);
        const c = instanceColor(tone, rng, species.name, seg.radius);
        pristine[i * 3] = c.r;
        pristine[i * 3 + 1] = c.g;
        pristine[i * 3 + 2] = c.b;
      });

      const dims = PROXY_DIMS[species.name];
      const proxyMatrix = new Float32Array(16);
      matrix
        .compose(
          worldPos.copy(pl.position).add(scale.set(0, dims.h * 0.45, 0)),
          pl.quaternion,
          scale.set(dims.r, dims.h * 0.55, dims.r),
        )
        .toArray(proxyMatrix, 0);

      blocks.push({ position: pl.position.clone(), matrices, pristine, proxyMatrix, tone });
      total += segments.length;
    }

    const manager = new LodManager(
      species.name,
      segmentGeometry,
      makeCoralMaterial(seed),
      proxyGeometry,
      proxyMaterial,
      blocks,
      PALETTES[species.name].susceptibility,
    );
    managers.push(manager);
    group.add(manager.nearMesh, manager.proxyMesh);
    stats.drawCalls += 2;
    stats.instances[species.name] = total;
  }

  // ---- Massive corals: instanced displaced-dome variants -------------------
  const variants = buildMassiveVariants(seed);
  const perVariant: { matrix: THREE.Matrix4; color: THREE.Color }[][] =
    variants.map(() => []);
  for (const pl of byKind('massive')) {
    const rng = colonyRng(pl);
    const variant = rangeInt(rng, 0, VARIANT_COUNT - 1);
    const s = range(rng, MASSIVE_SCALE_MIN, MASSIVE_SCALE_MAX);
    const sy = s * range(rng, 0.85, 1.15);
    worldQuat
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2)
      .premultiply(pl.quaternion);
    worldPos.copy(pl.position).y -= sy * MASSIVE_SINK;
    const tone = colonyTone('massive', rng);
    perVariant[variant].push({
      matrix: matrix.compose(worldPos, worldQuat, scale.set(s, sy, s)).clone(),
      color: instanceColor(tone, rng, 'massive'),
    });
  }
  let massiveCount = 0;
  perVariant.forEach((entries, v) => {
    if (entries.length === 0) return;
    const mesh = new THREE.InstancedMesh(variants[v], makeCoralMaterial(seed), entries.length);
    entries.forEach((e, i) => {
      mesh.setMatrixAt(i, e.matrix);
      mesh.setColorAt(i, e.color);
    });
    finishMesh(mesh, `coral-massive-${v}`, PALETTES.massive.susceptibility);
    massiveCount += entries.length;
  });
  stats.instances.massive = massiveCount;

  // ---- Soft corals: swaying tubes ------------------------------------------
  const tubeEntries: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  for (const pl of byKind('soft')) {
    const rng = colonyRng(pl);
    const tubes = growSoftCluster(rng);
    const tone = colonyTone('soft', rng);
    for (const tube of tubes) {
      worldPos.copy(tube.position).applyQuaternion(pl.quaternion).add(pl.position);
      worldQuat.copy(pl.quaternion).multiply(tube.quaternion);
      tubeEntries.push({
        matrix: matrix.compose(worldPos, worldQuat, tube.scale).clone(),
        color: instanceColor(tone, rng, 'soft'),
      });
    }
  }
  const softMesh = new THREE.InstancedMesh(makeTubeGeometry(), makeSwayMaterial(seed), tubeEntries.length);
  tubeEntries.forEach((e, i) => {
    softMesh.setMatrixAt(i, e.matrix);
    softMesh.setColorAt(i, e.color);
  });
  finishMesh(softMesh, 'coral-soft', PALETTES.soft.susceptibility);
  stats.instances.soft = tubeEntries.length;

  // ---- Bleaching pathway ----------------------------------------------------
  // Segment species bleach inside their LodManagers (they own the packing);
  // massive + soft keep the direct buffer lerp.
  const setBleaching = (t: number): void => {
    for (const m of managers) m.setBleaching(t);
    for (const b of bleachables) {
      const k = THREE.MathUtils.clamp(t, 0, 1) * b.susceptibility;
      const arr = b.mesh.instanceColor!.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = b.pristine[i] + (BLEACH_COLOR.r - b.pristine[i]) * k;
        arr[i + 1] = b.pristine[i + 1] + (BLEACH_COLOR.g - b.pristine[i + 1]) * k;
        arr[i + 2] = b.pristine[i + 2] + (BLEACH_COLOR.b - b.pristine[i + 2]) * k;
      }
      b.mesh.instanceColor!.needsUpdate = true;
    }
  };

  const updateLod = (cameraPos: THREE.Vector3): void => {
    for (const m of managers) m.update(cameraPos);
  };
  const lodSplit = (): Record<string, { near: number; far: number }> => {
    const out: Record<string, { near: number; far: number }> = {};
    managers.forEach((m, i) => (out[SEGMENT_SPECIES[i].name] = m.split()));
    return out;
  };

  // ---- Focus point ----------------------------------------------------------
  const centroid = new THREE.Vector3();
  for (const pl of placements) centroid.add(pl.position);
  centroid.divideScalar(Math.max(1, placements.length));
  let focus = centroid;
  let best = Infinity;
  for (const pl of placements) {
    const d = pl.position.distanceToSquared(centroid);
    if (d < best) {
      best = d;
      focus = pl.position;
    }
  }

  return { group, stats, focus: focus.clone(), setBleaching, placements, updateLod, lodSplit };
}
