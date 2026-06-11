/**
 * Camera + orbit controls. Clamped so the user can't dive under the seabed
 * or orbit out past where fog swallows everything.
 */

import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export interface CameraRig {
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
}

export function createCameraRig(domElement: HTMLElement, aspect: number): CameraRig {
  const camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 200);
  camera.position.set(16, 11, 20);

  const controls = new OrbitControls(camera, domElement);
  controls.target.set(0, 1.5, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 3;
  controls.maxDistance = 45;
  // Keep the camera above the horizon-ish: ~84° max polar stops sub-seabed views.
  controls.maxPolarAngle = Math.PI * 0.47;
  controls.update();

  return { camera, controls };
}
