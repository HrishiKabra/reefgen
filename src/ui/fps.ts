/**
 * Tiny rolling FPS meter. Also exposed on window.__reefgenFps so automated
 * checks (and curious users) can read the current frame rate.
 */

declare global {
  interface Window {
    __reefgenFps: number;
  }
}

export class FpsMeter {
  private el: HTMLElement;
  private frames = 0;
  private windowStart = performance.now();

  constructor(el: HTMLElement) {
    this.el = el;
    window.__reefgenFps = 0;
  }

  /** Call once per rendered frame; updates the readout every half second. */
  tick(): void {
    this.frames++;
    const now = performance.now();
    const elapsed = now - this.windowStart;
    if (elapsed >= 500) {
      const fps = (this.frames * 1000) / elapsed;
      window.__reefgenFps = fps;
      this.el.textContent = `${fps.toFixed(0)} fps`;
      this.frames = 0;
      this.windowStart = now;
    }
  }
}
