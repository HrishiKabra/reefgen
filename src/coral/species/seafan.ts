/**
 * Sea fan / gorgonian — space colonization grown in a curled vertical sheet.
 *
 * Real gorgonians grow perpendicular to the prevailing current to maximise
 * plankton capture, so the fan plane contains world-up and its NORMAL is the
 * reef's current direction (shared by all fans, ±15° per colony — the
 * coherent facing is what makes a reef read as having flow).
 *
 * The attractor cloud is the fan silhouette: an upward arc (20–160° off
 * horizontal) of radius R, uniformly dense (r = R·√u), curled downstream by a
 * parabolic offset along the normal, with ±3 cm of thickness jitter.
 */

import * as THREE from 'three/webgpu';
import { type Rng, range } from '../../core/prng';
import { spaceColonize } from '../spacecol';
import { type Segment } from '../segment';
import { type GrowContext, type SpeciesDef } from '../colony';

const { degToRad } = THREE.MathUtils;

// -- Tunables -----------------------------------------------------------
const RADIUS_MIN = 0.5, RADIUS_MAX = 0.9; // fan radius R (m)
const FACING_JITTER = 15; // per-colony deviation from the current azimuth (deg)
const ARC_MIN = 20, ARC_MAX = 160; // fan arc off horizontal (deg)
const ATTRACTORS = 450;
const CURL_MIN = 0.12, CURL_MAX = 0.2; // parabolic downstream bow, fraction of R
const THICKNESS = 0.03; // sheet half-thickness (m)
const STEM_HEIGHT = 0.08; // holdfast stem before the lattice starts (m)

const INFLUENCE = 0.14; // dI — see spacecol.ts on why these ratios matter
const KILL = 0.04; // dK
const STEP = 0.04;
const MAX_ITERATIONS = 140;
const PLANAR_DAMP = 0.4;
const R_TIP = 0.006, R_MAX = 0.035; // pipe-model leaf radius / holdfast cap
// ------------------------------------------------------------------------

function grow(rng: Rng, ctx: GrowContext): Segment[] {
  const R = range(rng, RADIUS_MIN, RADIUS_MAX);
  const azimuth = ctx.currentAzimuth + range(rng, -degToRad(FACING_JITTER), degToRad(FACING_JITTER));
  const curl = range(rng, CURL_MIN, CURL_MAX);

  // Fan frame: normal = current direction (horizontal), u = in-plane
  // horizontal, v = world up.
  const normal = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
  const u = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth));
  const v = new THREE.Vector3(0, 1, 0);

  const attractors: THREE.Vector3[] = [];
  for (let i = 0; i < ATTRACTORS; i++) {
    const ang = range(rng, degToRad(ARC_MIN), degToRad(ARC_MAX));
    const r = R * Math.sqrt(rng());
    const bow = curl * R * (r / R) ** 2 + range(rng, -THICKNESS, THICKNESS);
    attractors.push(
      new THREE.Vector3()
        .addScaledVector(u, Math.cos(ang) * r)
        .addScaledVector(v, Math.sin(ang) * r + STEM_HEIGHT)
        .addScaledVector(normal, bow),
    );
  }

  const stem = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, STEM_HEIGHT * 0.5, 0),
    new THREE.Vector3(0, STEM_HEIGHT, 0),
  ];

  return spaceColonize(attractors, stem, {
    influence: INFLUENCE,
    kill: KILL,
    step: STEP,
    maxIterations: MAX_ITERATIONS,
    planeNormal: normal,
    planarDamp: PLANAR_DAMP,
    rTip: R_TIP,
    rMax: R_MAX,
  }, rng);
}

export const SEAFAN: SpeciesDef = { name: 'seafan', grow };
