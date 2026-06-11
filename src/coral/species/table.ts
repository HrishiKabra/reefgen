/**
 * Table Acropora — short stout pedestal, then a wide horizontal plate.
 *
 * Growth recipe (all tunables live in this file), two phases switched by the
 * apex's height-above-base h against a per-colony tableHeight:
 *
 * PHASE 1 (pedestal): A(h) climbs in short, thick steps with slight wander
 * until it reaches tableHeight. Real tables sit on a short stout column —
 * tableHeight is only 0.3–0.8 m and the pedestal radius is several times
 * the spoke radius. The plate radius is the impressive dimension.
 *
 * PHASE 2 (plate): the apex radiates K spokes, pitched nearly horizontal
 * and rolled to evenly spread azimuths. Each spoke H(d) extends outward and
 * bifurcates in-plane; a flatten-tropism keeps the whole plate level with a
 * faint upward curl at the rim.
 */

import { MathUtils } from 'three/webgpu';
import { type Rng, range, rangeInt } from '../../core/prng';
import { M, type Module, type Rules, rewrite } from '../lsystem';
import { interpret } from '../interpret';
import { TROPISM_FLATTEN, TROPISM_UP, type TurtleParams } from '../turtle';
import { type Segment } from '../segment';
import { type SpeciesDef } from '../colony';

const { degToRad } = MathUtils;

// -- Tunables -----------------------------------------------------------
const TABLE_HEIGHT_MIN = 0.3, TABLE_HEIGHT_MAX = 0.8; // pedestal height (m)
const R0_MIN = 0.1, R0_MAX = 0.16; // pedestal radius (m) — stout
const SPOKE_RADIUS_MUL = 0.3; // spoke radius as a fraction of pedestal's (≈3–4× thinner)
const STEP_MIN = 0.1, STEP_MAX = 0.16; // pedestal climb step (m)
const SPOKES_MIN = 5, SPOKES_MAX = 8; // K
const SPOKE_PITCH_MIN = 80, SPOKE_PITCH_MAX = 90; // off vertical (deg) — near-horizontal
const SPOKE_DEPTH_MIN = 4, SPOKE_DEPTH_MAX = 5; // in-plane branching generations
const P_FAN = 0.65; // chance of each in-plane bifurcation — high enough for a dense plate
const FAN_MIN = 18, FAN_MAX = 32; // in-plane bifurcation angle (deg)
const SPOKE_LEN_MIN = 0.15, SPOKE_LEN_MAX = 0.24; // plate segment length (m)

const TURTLE: TurtleParams = {
  fTaper: 0.96,
  branchTaper: 0.85,
  rTip: 0.008,
  upStrength: 0.2, // keeps the pedestal column vertical against wander
  flattenStrength: 0.3, // pulls plate spokes level
  flattenCurl: 0.08, // faint upward curl at the rim
};
// ------------------------------------------------------------------------

function makeRules(tableHeight: number, spokeDepth: number): Rules {
  return {
    // PHASE 1 → PHASE 2 switch on height climbed.
    A: (p, rng) => {
      const h = p[0];
      if (h < tableHeight) {
        const step = range(rng, STEP_MIN, STEP_MAX);
        return [
          M('F', step),
          M('/', range(rng, -0.6, 0.6)),
          M('&', range(rng, -degToRad(6), degToRad(6))),
          M('A', h + step),
        ];
      }
      // Plate: radiate K near-horizontal spokes, azimuths evenly spread + jitter.
      const k = rangeInt(rng, SPOKES_MIN, SPOKES_MAX);
      const azBase = range(rng, 0, Math.PI * 2);
      const out: Module[] = [];
      for (let i = 0; i < k; i++) {
        out.push(
          M('['),
          M('/', azBase + (i / k) * Math.PI * 2 + range(rng, -0.25, 0.25)),
          M('&', range(rng, degToRad(SPOKE_PITCH_MIN), degToRad(SPOKE_PITCH_MAX))),
          M('!', SPOKE_RADIUS_MUL), // step down from stout pedestal to thin spoke
          M('T', TROPISM_FLATTEN),
          M('F', range(rng, SPOKE_LEN_MIN, SPOKE_LEN_MAX)),
          M('H', spokeDepth),
          M(']'),
        );
      }
      return out;
    },

    // Plate spoke: extend outward, bifurcate in-plane (yaw — the turtle's
    // local Z is near-vertical after the spoke pitch, so yaw fans within
    // the plate plane; flatten-tropism corrects any drift).
    H: (p, rng) => {
      const d = p[0];
      if (d <= 0) return [];
      const out: Module[] = [M('F', range(rng, SPOKE_LEN_MIN, SPOKE_LEN_MAX))];
      if (rng() < P_FAN) {
        out.push(M('['), M('+', range(rng, degToRad(FAN_MIN), degToRad(FAN_MAX))), M('H', d - 1), M(']'));
      }
      if (rng() < P_FAN) {
        out.push(M('['), M('-', range(rng, degToRad(FAN_MIN), degToRad(FAN_MAX))), M('H', d - 1), M(']'));
      }
      out.push(M('H', d - 1));
      return out;
    },
  };
}

function grow(rng: Rng): Segment[] {
  const tableHeight = range(rng, TABLE_HEIGHT_MIN, TABLE_HEIGHT_MAX);
  const r0 = range(rng, R0_MIN, R0_MAX);
  const spokeDepth = rangeInt(rng, SPOKE_DEPTH_MIN, SPOKE_DEPTH_MAX);
  const rules = makeRules(tableHeight, spokeDepth);

  // Iterations: enough for the tallest pedestal at the shortest step,
  // plus the spoke generations.
  const iterations = Math.ceil(TABLE_HEIGHT_MAX / STEP_MIN) + spokeDepth + 2;
  const axiom = [M('T', TROPISM_UP), M('A', 0)];
  const modules = rewrite(axiom, rules, iterations, rng);
  return interpret(modules, r0, TURTLE);
}

export const TABLE: SpeciesDef = { name: 'table', grow };
