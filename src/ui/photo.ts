/**
 * Photo mode: press P → hide UI, render one frame at 2× pixel ratio,
 * download the canvas as a PNG named after the seed, restore everything.
 */

import * as THREE from 'three/webgpu';

export interface PhotoModeOptions {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  seed: string;
  hideUi: () => void;
  showUi: () => void;
}

export function setupPhotoMode(opts: PhotoModeOptions): () => Promise<void> {
  let busy = false;

  const shoot = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    const { renderer, scene, camera, seed } = opts;
    opts.hideUi();
    const prevRatio = renderer.getPixelRatio();
    try {
      renderer.setPixelRatio(2);
      renderer.render(scene, camera);
      // Capture in the same task — the WebGPU present completes before JS resumes.
      const blob = await new Promise<Blob | null>((res) =>
        renderer.domElement.toBlob(res, 'image/png'),
      );
      if (!blob) throw new Error('canvas.toBlob returned null');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reefgen-${seed}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      renderer.setPixelRatio(prevRatio);
      opts.showUi();
      busy = false;
    }
  };

  window.addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') void shoot();
  });
  return shoot;
}
