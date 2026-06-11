/**
 * Species contracts. Segment species (staghorn, table, seafan) implement
 * SpeciesDef: grow() turns one forked RNG stream into a colony-local segment
 * list, baked through the shared instanced-cylinder path. Massive and soft
 * corals have their own bake paths in reef.ts (displaced-sphere variants and
 * swaying tubes respectively) but share the same per-colony RNG keying:
 * `coral:<species>:<placementIndex>`.
 */

import { type Rng } from '../core/prng';
import { type Segment } from './segment';

export type SpeciesName = 'staghorn' | 'table' | 'seafan' | 'massive' | 'soft';

/** Reef-wide context a species may need while growing. */
export interface GrowContext {
  /** Prevailing current azimuth (radians) — sea fans grow perpendicular to it. */
  currentAzimuth: number;
}

export interface SpeciesDef {
  name: SpeciesName;
  grow: (rng: Rng, ctx: GrowContext) => Segment[];
}
