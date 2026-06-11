/**
 * Staghorn Acropora — branching thicket, growth biased upward toward light.
 *
 * Growth recipe (all tunables live in this file):
 * Every apex A(d) extends its branch one segment, sheds 2 (sometimes 3)
 * side branches pitched outward and rolled around the axis, and continues
 * as the leader with a slight wander. Side branches are dropped
 * stochastically (P_BRANCH) so the antlers come out irregular, and a
 * persistent up-tropism straightens leaders vertically the way real
 * staghorn reaches for light: lower branches lean out, tips point up.
 */

import { MathUtils } from 'three/webgpu';
import { type Rng, range, rangeInt } from '../../core/prng';
import { M, type Module, type Rules, rewrite } from '../lsystem';
import { interpret } from '../interpret';
import { TROPISM_UP, type TurtleParams } from '../turtle';
import { type Segment } from '../segment';
import { type SpeciesDef } from '../colony';

const { degToRad } = MathUtils;

// -- Tunables -----------------------------------------------------------
const DEPTH_MIN = 5, DEPTH_MAX = 6; // branching generations
const P_BRANCH = 0.85; // chance each of the 2 main side branches appears
const P_TRIDENT = 0.2; // chance of a 3rd side branch
const PITCH_MIN = 28, PITCH_MAX = 38; // side-branch angle off the parent (deg)
const LEADER_WANDER = 8; // leader pitch jitter (deg)
const SEG_LEN_MIN = 0.16, SEG_LEN_MAX = 0.26; // metres
const R0_MIN = 0.05, R0_MAX = 0.09; // base radius (m)

const TURTLE: TurtleParams = {
  fTaper: 0.93,
  branchTaper: 0.72,
  rTip: 0.008,
  upStrength: 0.12, // light tropism susceptibility
  flattenStrength: 0,
  flattenCurl: 0,
};
// ------------------------------------------------------------------------

const rules: Rules = {
  A: (p, rng) => {
    const d = p[0];
    if (d <= 0) return []; // tip terminates

    const out: Module[] = [M('F', range(rng, SEG_LEN_MIN, SEG_LEN_MAX))];

    // Side branches spread around the axis: two roughly opposed rolls,
    // occasionally a third between them. Each may be dropped.
    const baseRoll = range(rng, 0, Math.PI * 2);
    const rolls: number[] = [];
    if (rng() < P_BRANCH) rolls.push(baseRoll);
    if (rng() < P_BRANCH) rolls.push(baseRoll + Math.PI + range(rng, -0.4, 0.4));
    if (rng() < P_TRIDENT) rolls.push(baseRoll + Math.PI / 2 + range(rng, -0.4, 0.4));
    for (const roll of rolls) {
      out.push(
        M('['),
        M('/', roll),
        M('&', range(rng, degToRad(PITCH_MIN), degToRad(PITCH_MAX))),
        M('A', d - 1),
        M(']'),
      );
    }

    // Leader continues with slight wander; up-tropism does the straightening.
    out.push(
      M('/', range(rng, -0.5, 0.5)),
      M('&', range(rng, -degToRad(LEADER_WANDER), degToRad(LEADER_WANDER))),
      M('A', d - 1),
    );
    return out;
  },
};

function grow(rng: Rng): Segment[] {
  const depth = rangeInt(rng, DEPTH_MIN, DEPTH_MAX);
  const r0 = range(rng, R0_MIN, R0_MAX);
  const axiom = [M('T', TROPISM_UP), M('A', depth)];
  const modules = rewrite(axiom, rules, depth + 2, rng);
  return interpret(modules, r0, TURTLE);
}

export const STAGHORN: SpeciesDef = { name: 'staghorn', grow };
