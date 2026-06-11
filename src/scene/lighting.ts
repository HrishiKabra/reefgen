/**
 * Underwater lighting + fog. Depth attenuation is faked with exponential fog
 * tinted blue-green; the background is the same colour so geometry dissolves
 * into open water instead of hitting a skybox edge.
 */

import * as THREE from 'three/webgpu';

export const WATER_COLOR = new THREE.Color(0x07293c); // deep blue-green

/** Sun direction (normalized, pointing up toward the sun) — god-ray shafts align to it. */
export const SUN_DIRECTION = new THREE.Vector3(20, 60, 10).normalize();

export function setupLightingAndFog(scene: THREE.Scene): void {
  scene.background = WATER_COLOR.clone();
  // Dense enough that the terrain edge (~60m out) fully dissolves into open water.
  scene.fog = new THREE.FogExp2(WATER_COLOR.clone(), 0.042);

  // Sun filtering down from the surface — cool blue-white, angled.
  const sun = new THREE.DirectionalLight(0xa8cfe0, 2.2);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(65);
  scene.add(sun);

  // Hemisphere fill: brighter blue from above (downwelling light),
  // darker green-blue bounce from the sand below.
  const hemi = new THREE.HemisphereLight(0x4f86a8, 0x1c3a40, 0.9);
  scene.add(hemi);
}
