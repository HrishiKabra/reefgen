/**
 * Screensaver drift: a slow auto-orbit around the reef focus. Any pointer
 * interaction with the canvas hands control back to the orbit controls.
 */

import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const THETA_RATE = 0.03; // rad/s — one lap ≈ 3.5 min
const R_BASE = 14, R_SWING = 4;
const H_BASE = 4, H_SWING = 1.5;

export class DriftCamera {
  enabled = false;
  /** Called when user input kicks the screensaver off (syncs the GUI checkbox). */
  onAutoExit: (() => void) | null = null;
  private t = 0;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private controls: OrbitControls,
    private focus: THREE.Vector3,
  ) {
    controls.domElement?.addEventListener('pointerdown', () => {
      if (this.enabled) {
        this.stop();
        this.onAutoExit?.();
      }
    });
  }

  start(): void {
    this.enabled = true;
    this.controls.enabled = false;
  }

  stop(): void {
    if (!this.enabled) return;
    this.enabled = false;
    // Hand back to orbit controls without a view jump.
    this.controls.target.copy(this.focus);
    this.controls.enabled = true;
    this.controls.update();
  }

  update(dt: number): void {
    if (!this.enabled) return;
    this.t += dt;
    const theta = this.t * THETA_RATE;
    const r = R_BASE + R_SWING * Math.sin(this.t * 0.011);
    const h = this.focus.y + H_BASE + H_SWING * Math.sin(this.t * 0.007);
    this.camera.position.set(
      this.focus.x + r * Math.cos(theta),
      h,
      this.focus.z + r * Math.sin(theta),
    );
    this.camera.lookAt(this.focus);
  }
}
