/**
 * Generic parametric, stochastic L-system engine.
 *
 * Modules are objects ({ sym, p }) rather than characters in a string, so
 * parameters stay numeric and there's no parsing step. Production rules are
 * functions (params, rng) => Module[]; any symbol without a rule is terminal
 * and passes through unchanged (the turtle interprets those geometrically).
 *
 * Stochastic rules draw every decision from the rng they're handed — one
 * forked stream per colony — so the same seed always grows the same coral.
 */

import { type Rng } from '../core/prng';

export interface Module {
  sym: string;
  p: number[];
}

/** Shorthand module constructor: M('F', 0.2) === { sym: 'F', p: [0.2] } */
export const M = (sym: string, ...p: number[]): Module => ({ sym, p });

export type Rules = Record<string, (p: number[], rng: Rng) => Module[]>;

/**
 * Repeatedly rewrite the axiom with the rules. Stops early once no rule
 * fired (all growing apexes have terminated).
 */
export function rewrite(axiom: Module[], rules: Rules, iterations: number, rng: Rng): Module[] {
  let current = axiom;
  for (let i = 0; i < iterations; i++) {
    const next: Module[] = [];
    let fired = false;
    for (const m of current) {
      const rule = rules[m.sym];
      if (rule) {
        next.push(...rule(m.p, rng));
        fired = true;
      } else {
        next.push(m);
      }
    }
    current = next;
    if (!fired) break;
  }
  return current;
}
