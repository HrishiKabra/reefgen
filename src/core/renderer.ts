/**
 * Renderer setup. We use three's WebGPURenderer, which transparently falls
 * back to a WebGL2 backend when WebGPU isn't available (older Safari, etc.).
 * One renderer, one (node-)material system, both backends.
 */

import * as THREE from 'three/webgpu';

export interface RendererInfo {
  renderer: THREE.WebGPURenderer;
  backend: 'webgpu' | 'webgl2';
}

export async function createRenderer(container: HTMLElement): Promise<RendererInfo> {
  const renderer = new THREE.WebGPURenderer({ antialias: true });

  // Hard requirement: 60fps at 1x pixel ratio. Cap DPR so retina displays
  // don't quietly quadruple the fragment load.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  // Picks the WebGPU backend if navigator.gpu exists, WebGL2 otherwise.
  await renderer.init();

  const backend: RendererInfo['backend'] =
    (renderer.backend.constructor.name === 'WebGPUBackend') ? 'webgpu' : 'webgl2';
  console.info(`[reefgen] rendering backend: ${backend}`);

  container.appendChild(renderer.domElement);
  return { renderer, backend };
}
