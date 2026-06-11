/**
 * Reefgen bootstrap: seed → renderer → scene → render loop.
 */

import * as THREE from 'three/webgpu';
import { createRenderer } from './core/renderer';
import { createCameraRig } from './core/camera';
import { getOrCreateSeed } from './core/seed';
import { createSeabed } from './scene/seabed';
import { setupLightingAndFog } from './scene/lighting';
import { buildReef } from './coral/reef';
import { buildObstacleGrid } from './scene/obstacles';
import { buildFish } from './fish/fish';
import { buildParticles } from './scene/particles';
import { buildGodRays } from './scene/godrays';
import { FpsMeter } from './ui/fps';
import { setupPhotoMode } from './ui/photo';
import { DriftCamera } from './ui/drift';
import { buildPanel } from './ui/panel';

async function main(): Promise<void> {
  const container = document.getElementById('app')!;
  const seed = getOrCreateSeed();
  console.info(`[reefgen] seed: ${seed}`);

  const { renderer } = await createRenderer(container);
  const { camera, controls } = createCameraRig(renderer.domElement, container.clientWidth / container.clientHeight);

  const scene = new THREE.Scene();
  setupLightingAndFog(scene);

  const seabed = createSeabed(seed);
  scene.add(seabed.mesh);

  const reef = buildReef(seed, seabed.heightAt);
  scene.add(reef.group);
  console.info(
    `[reefgen] reef: ${reef.stats.colonies} colonies,`,
    reef.stats.instances,
  );
  const obstacles = buildObstacleGrid(reef.placements, seabed.heightAt);
  const fish = buildFish(seed, obstacles);
  scene.add(fish.group);
  const particles = buildParticles(seed, seabed.heightAt);
  scene.add(particles.group);
  scene.add(buildGodRays(seed));
  console.info('[reefgen] fish:', fish.stats, 'particles:', particles.counts);

  // Debug handle for automated checks (determinism, fps, camera moves).
  (window as any).__reefgen = {
    stats: reef.stats,
    group: reef.group,
    setBleaching: reef.setBleaching,
    fish,
    obstacles,
    particles: particles.group,
    camera,
    controls,
    renderer,
    lodSplit: reef.lodSplit,
  };

  // Frame the densest part of the reef: orbit around the focus colony from a
  // mid-distance, slightly elevated vantage.
  controls.target.copy(reef.focus).y += 1.2;
  camera.position.set(reef.focus.x + 9, reef.focus.y + 6, reef.focus.z + 11);
  controls.update();

  const fps = new FpsMeter(document.getElementById('fps')!);
  const fpsEl = document.getElementById('fps')!;

  const drift = new DriftCamera(camera, controls, reef.focus.clone().setY(reef.focus.y + 1));

  const panel = buildPanel({
    setBleaching: reef.setBleaching,
    setScreensaver: (on) => (on ? drift.start() : drift.stop()),
    photo: () => void photo(),
  });
  drift.onAutoExit = () => panel.syncScreensaver(false);

  const photo = setupPhotoMode({
    renderer,
    scene,
    camera,
    seed,
    hideUi: () => {
      fpsEl.style.display = 'none';
      panel.gui.hide();
    },
    showUi: () => {
      fpsEl.style.display = '';
      panel.gui.show();
    },
  });

  Object.assign((window as any).__reefgen, { drift, panel, photo: () => photo() });

  window.addEventListener('resize', () => {
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
  });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05); // clamp tab-switch spikes
    fish.update(dt);
    drift.update(dt);
    if (!drift.enabled) controls.update();
    reef.updateLod(camera.position);
    renderer.render(scene, camera);
    fps.tick();
  });
}

main().catch((err) => {
  console.error('[reefgen] failed to start:', err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="color:#fbb;position:fixed;top:40px;left:8px;">Reefgen failed to start: ${String(err)}</pre>`,
  );
});
