/**
 * Seabed terrain: a plane displaced by seeded FBM noise, with a fine
 * anisotropic ripple term layered on top for the sandy, current-combed look.
 * Built once on the CPU at load — it's static, so this costs nothing per frame.
 */

import * as THREE from 'three/webgpu';
import { ValueNoise2D } from '../core/noise';
import { forkRng } from '../core/prng';
import { causticEmissive } from './caustics';

export const SEABED_SIZE = 120; // metres on a side
const SEGMENTS = 256;
const HILL_HEIGHT = 8.0; // broad dune/rubble-mound relief
const RIPPLE_HEIGHT = 0.06; // fine sand ripples

export interface Seabed {
  mesh: THREE.Mesh;
  /** Terrain height at world (x, z) — coral placement will sit colonies on this in M2. */
  heightAt: (x: number, z: number) => number;
}

export function createSeabed(seed: string): Seabed {
  const noise = new ValueNoise2D(forkRng(seed, 'terrain'));
  const rippleNoise = new ValueNoise2D(forkRng(seed, 'terrain-ripples'));

  const heightAt = (x: number, z: number): number => {
    // Broad relief: 5 octaves of FBM, slightly bowl-biased toward the centre
    // so the reef reads as a sheltered patch rather than an endless plain.
    const h = noise.fbm(x * 0.025, z * 0.025, 5) * HILL_HEIGHT;
    const bowl = (x * x + z * z) / (SEABED_SIZE * SEABED_SIZE) * 2.5;

    // Sand ripples: near-parallel waves perpendicular to the "current" (x axis),
    // with their phase wobbled by noise so they meander like real ripple fields.
    const wobble = rippleNoise.sample(x * 0.15, z * 0.15) * 6.0;
    const ripple = Math.sin(x * 4.0 + wobble) * RIPPLE_HEIGHT;

    return h + bowl + ripple;
  };

  const geometry = new THREE.PlaneGeometry(SEABED_SIZE, SEABED_SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2); // lie flat, +Y up

  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardNodeMaterial({
    color: 0x9e9176, // calcareous sand, dimmed for depth
    roughness: 0.95,
    metalness: 0.0,
  });
  material.emissiveNode = causticEmissive(seed, 0.22); // sand catches the most light

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'seabed';

  return { mesh, heightAt };
}
