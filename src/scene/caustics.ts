/**
 * Procedural animated caustics — a projected pattern evaluated analytically
 * in the fragment shader of every receiving material. No texture asset, no
 * render pass: two counter-scrolling sine-interference layers in world XZ,
 * sharpened into filaments with pow(), gated by the world normal so only
 * upward-facing surfaces (seabed, coral tops, plate corals) catch light.
 *
 * The scroll direction is the per-seed current azimuth — the same flow the
 * sea fans face and the marine snow drifts with.
 */

import { clamp, normalWorld, positionWorld, pow, sin, time, vec3 } from 'three/tsl';
import { forkRng } from '../core/prng';

const CAUSTIC_TINT = [0.65, 0.85, 0.95] as const; // pale water-light cyan

/** Emissive node: world-space animated caustic light. One per material. */
export function causticEmissive(seed: string, strength = 0.4) {
  const azimuth = forkRng(seed, 'current')() * Math.PI * 2;
  const dx = Math.cos(azimuth);
  const dz = Math.sin(azimuth);

  const qx = positionWorld.x.mul(1.4); // ~2–4 m filament spacing, like 5–10 m depth
  const qz = positionWorld.z.mul(1.4);

  // Layer 1 scrolls with the current, layer 2 against it — the interference
  // wanders instead of marching, like light through a real chop.
  const a = sin(qx.add(sin(qz.mul(1.3).add(time.mul(0.7)))).add(time.mul(0.45 * dx)));
  const b = sin(qz.mul(1.1).add(sin(qx.mul(0.9).sub(time.mul(0.6)))).sub(time.mul(0.45 * dz)));

  const interference = a.mul(b).mul(0.5).add(0.5); // [0,1], bright where layers agree
  const filaments = pow(clamp(interference, 0, 1), 5.0); // sharpen into thin ribbons

  const upGate = pow(clamp(normalWorld.y, 0, 1), 2); // tops only, soft rolloff
  return vec3(...CAUSTIC_TINT).mul(filaments.mul(upGate).mul(strength));
}
