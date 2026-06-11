/**
 * Seed handling. The seed lives in the URL (?seed=...) so reefs are shareable:
 * same seed → identical reef.
 */

const SEED_PARAM = 'seed';

/** Words used to build memorable default seeds (e.g. "coral-drift-407"). */
const WORDS = [
  'coral', 'drift', 'lagoon', 'pelagic', 'staghorn', 'manta', 'azure',
  'fathom', 'atoll', 'tide', 'kelp', 'moray', 'pearl', 'reef', 'swell',
  'abyss', 'nudi', 'wrasse', 'briny', 'sunlit',
];

/** Generate a fresh seed string from real entropy (only place we don't use the PRNG — this *creates* seeds). */
export function randomSeed(): string {
  const buf = new Uint32Array(3);
  crypto.getRandomValues(buf);
  const a = WORDS[buf[0] % WORDS.length];
  const b = WORDS[buf[1] % WORDS.length];
  return `${a}-${b}-${buf[2] % 1000}`;
}

/** Read the seed from the URL, or create one and write it back so the link is shareable. */
export function getOrCreateSeed(): string {
  const url = new URL(window.location.href);
  let seed = url.searchParams.get(SEED_PARAM);
  if (!seed) {
    seed = randomSeed();
    url.searchParams.set(SEED_PARAM, seed);
    history.replaceState(null, '', url);
  }
  return seed;
}

/** Set a new seed in the URL (used by the "New Reef" button in later milestones). */
export function setSeed(seed: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(SEED_PARAM, seed);
  history.replaceState(null, '', url);
}
