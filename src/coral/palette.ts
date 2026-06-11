/**
 * Indo-Pacific reef palette system.
 *
 * Each species has a few realistic base tones; a colony picks one tone from
 * its forked RNG stream, and every instance jitters it slightly (lightness,
 * hue). For branching species, thin segments (tips) lighten toward pale —
 * the classic pale-growth-tip Acropora look.
 *
 * Bleaching: colors lerp toward bone-white, scaled by a per-species
 * susceptibility (gorgonians barely bleach; hard corals fully).
 */

import * as THREE from 'three/webgpu';
import { type Rng, pick, range } from '../core/prng';
import { type SpeciesName } from './colony';

export const BLEACH_COLOR = new THREE.Color(0xf7f3ea);

interface Tone {
  h: number;
  s: number;
  l: number;
}

export interface PaletteSpec {
  tones: Tone[];
  /** Segment radius below which tip-lightening reaches full strength (0 disables). */
  tipRef: number;
  /** How strongly this species bleaches (1 = fully white at slider max). */
  susceptibility: number;
}

export const PALETTES: Record<SpeciesName, PaletteSpec> = {
  staghorn: {
    tones: [
      { h: 0.09, s: 0.55, l: 0.55 }, // ochre
      { h: 0.11, s: 0.5, l: 0.6 }, // golden tan
      { h: 0.75, s: 0.35, l: 0.55 }, // blue-tipped violet
      { h: 0.22, s: 0.3, l: 0.55 }, // pale green
    ],
    tipRef: 0.035,
    susceptibility: 1.0,
  },
  table: {
    tones: [
      { h: 0.16, s: 0.45, l: 0.48 }, // olive
      { h: 0.04, s: 0.4, l: 0.62 }, // pink-tan
      { h: 0.08, s: 0.5, l: 0.45 }, // warm brown
    ],
    tipRef: 0.045,
    susceptibility: 1.0,
  },
  seafan: {
    tones: [
      { h: 0.98, s: 0.7, l: 0.45 }, // crimson
      { h: 0.06, s: 0.8, l: 0.55 }, // orange
      { h: 0.88, s: 0.6, l: 0.5 }, // magenta
      { h: 0.13, s: 0.8, l: 0.55 }, // yellow
    ],
    tipRef: 0, // fans are evenly colored
    susceptibility: 0.35, // gorgonians don't really bleach
  },
  massive: {
    tones: [
      { h: 0.12, s: 0.45, l: 0.44 }, // mustard
      { h: 0.2, s: 0.3, l: 0.4 }, // olive
      { h: 0.83, s: 0.18, l: 0.42 }, // purple-brown
      { h: 0.38, s: 0.22, l: 0.4 }, // muted sea green
    ],
    tipRef: 0,
    susceptibility: 0.9,
  },
  soft: {
    tones: [
      { h: 0.93, s: 0.55, l: 0.7 }, // pink
      { h: 0.1, s: 0.4, l: 0.75 }, // cream
      { h: 0.7, s: 0.4, l: 0.68 }, // lavender
      { h: 0.05, s: 0.6, l: 0.7 }, // peach
    ],
    tipRef: 0,
    susceptibility: 0.5,
  },
};

/** Pick this colony's base tone (one draw + slight per-colony lightness shift). */
export function colonyTone(species: SpeciesName, rng: Rng): THREE.Color {
  const t = pick(rng, PALETTES[species].tones);
  return new THREE.Color().setHSL(t.h, t.s, THREE.MathUtils.clamp(t.l + range(rng, -0.04, 0.04), 0, 1));
}

const PALE_TIP = new THREE.Color(0xf2ead8);
const hsl = { h: 0, s: 0, l: 0 };

/**
 * Derive one instance's color from the colony tone: small hue/lightness
 * jitter, plus tip-lightening driven by segment radius (0 = no tip effect).
 */
export function instanceColor(base: THREE.Color, rng: Rng, species: SpeciesName, radius = Infinity): THREE.Color {
  base.getHSL(hsl);
  const c = new THREE.Color().setHSL(
    (hsl.h + range(rng, -0.02, 0.02) + 1) % 1,
    hsl.s,
    THREE.MathUtils.clamp(hsl.l + range(rng, -0.06, 0.06), 0, 1),
  );
  const tipRef = PALETTES[species].tipRef;
  if (tipRef > 0 && radius < tipRef) {
    const tipness = 1 - radius / tipRef;
    c.lerp(PALE_TIP, tipness * 0.55);
  }
  return c;
}
