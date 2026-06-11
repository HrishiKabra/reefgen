# Reefgen 🪸

**Every seed grows a unique coral reef — procedurally, in your browser, at 60fps.**

![Reefgen — a procedurally generated coral reef](docs/hero.gif)

**[▶ Live demo](https://hrishikabra.github.io/reefgen/)** · try a seed: [`azure-staghorn-383`](https://hrishikabra.github.io/reefgen/?seed=azure-staghorn-383) · [`coral-drift-407`](https://hrishikabra.github.io/reefgen/?seed=coral-drift-407) · [`manta-atoll-77`](https://hrishikabra.github.io/reefgen/?seed=manta-atoll-77)

No backend, no assets, no API calls — a pure static site. Every coral, fish, dune,
and light shaft is grown from a single seed string in the URL, so **a reef is a
shareable link**: same seed, same reef, down to the last branch (verified by hashing
the GPU instance buffers).

- 🌱 **Five coral growth systems**: stochastic L-systems (staghorn & table *Acropora*),
  space colonization (gorgonian sea fans), noise-displaced domes (*Porites*),
  vertex-shader-swaying soft corals
- 🐟 **Boid fish schools** with coral avoidance, plus a solitary patroller on a seeded loop
- ☀️ **Analytic caustics & god rays**, marine snow drifting with a per-seed current,
  bubble vents
- 📸 **Photo mode** — press <kbd>P</kbd> for a 2× resolution PNG named after the seed
- 🛋️ **Screensaver mode** — slow auto-drift orbit; any input hands control back
- 🤍 **Bleaching slider** — watch the hard corals pale while the gorgonians keep their
  color, the way a real bleaching event reads

## Gallery

| [`azure-staghorn-383`](https://hrishikabra.github.io/reefgen/?seed=azure-staghorn-383) | [`coral-drift-407`](https://hrishikabra.github.io/reefgen/?seed=coral-drift-407) |
| --- | --- |
| ![](docs/seed-azure-staghorn-383.png) | ![](docs/seed-coral-drift-407.png) |

| [`manta-atoll-77`](https://hrishikabra.github.io/reefgen/?seed=manta-atoll-77) | [`pelagic-pearl-512`](https://hrishikabra.github.io/reefgen/?seed=pelagic-pearl-512) — bleached |
| --- | --- |
| ![](docs/seed-manta-atoll-77.png) | ![](docs/bleached.png) |

## How it works

```mermaid
flowchart LR
    S["seed string<br/>(?seed=...)"] --> F["forked PRNG streams<br/>mulberry32, one per subsystem"]
    F --> T["terrain<br/>seeded FBM heightfield"]
    F --> L["L-systems<br/>staghorn + table Acropora"]
    F --> SC["space colonization<br/>sea fans"]
    F --> P["placement<br/>noise-masked dart throwing"]
    T --> B["instanced bake<br/>1 InstancedMesh / species<br/>+ per-colony LOD"]
    L --> B
    SC --> B
    P --> B
    B --> R["render loop<br/>CPU boids · TSL vertex sway,<br/>caustics, particles"]
```

**Determinism.** All randomness flows through a tiny seeded PRNG (mulberry32); every
subsystem forks its own stream (`forkRng(seed, 'terrain')`, `coral:staghorn:12`, …), so
tuning one species never reshuffles another. `Math.random()` does not appear in the
codebase.

**Branching corals — parametric stochastic L-systems.** An apex module `A(d)` rewrites
into a segment plus 2–3 side branches (each dropped with some probability — that's where
the natural irregularity comes from), while a tropism term bends every step toward the
light. Table corals use a two-phase grammar: climb a short stout pedestal, then radiate
near-horizontal spokes under a plate-flattening tropism. Each species is one small,
heavily commented "recipe" file.

**Sea fans — space colonization.** ~450 attractor points are seeded in a curled,
fan-shaped sheet whose normal faces the reef's per-seed current; branches grow toward
attractors (influence 0.14 m), consume them (kill 0.04 m), and step 0.04 m at a time —
those ratios produce the dense reticulate lattice. Branch radii come from the pipe model
(Murray's law), so taper falls out of topology for free.

**Fish — classic boids + a clearance grid.** Separation/alignment/cohesion run on the
CPU (~150 fish is a few thousand ops/frame). Coral avoidance never touches the ~10k
coral instances: a 64×64 heightfield baked from colony bounding cylinders answers
"how low can I fly here?" in O(1), and each fish probes it 3× per frame.

**Caustics — three lines of math, no texture.** Two counter-scrolling sine-interference
layers in world space, sharpened with `pow()`, gated by `normalWorld.y` so they land on
the seabed and coral tops alike. God rays are a dozen additive instanced cones with a
view-angle silhouette fade. Marine snow and bubbles are single merged meshes animated
entirely in the vertex shader (WebGPU caps point primitives at 1px — so no `THREE.Points`).

**Rendering.** Three.js `WebGPURenderer` with automatic WebGL2 fallback — one renderer,
one node-material system, both backends. All coral is GPU-instanced (one draw call per
species); colonies beyond 25 m swap to single tinted ellipsoid imposters (hysteresis at
25/28 m so nothing pops while you orbit).

## Performance

Measured on an Apple Silicon MacBook Air, 1× pixel ratio, default reef (70 colonies):

| Metric | Value |
| --- | --- |
| Frame rate | 60 fps (every milestone gated on this) |
| Draw calls | 18 |
| Triangles, default view | ~406k |
| Triangles, pulled-back view (LOD active) | ~162k (−60%) |
| Coral instances | ~10.3k across 5 species |
| Per-frame CPU | boids + LOD scan; particles/sway/caustics are all GPU |

## Development

```bash
npm install
npm run dev    # vite dev server
npm run build  # type-check + production build (static, deploys anywhere)
```

The deploy is plain GitHub Pages via Actions (`.github/workflows/deploy.yml`) — the
bundle is path-relative (`base: './'`), so it serves from any subpath.

Built by [Hrishi Kabra](https://github.com/HrishiKabra) — PADI Master Scuba Diver;
coral morphology accuracy matters to me. Technical decisions are logged one line each
in [DECISIONS.md](DECISIONS.md).

## License

MIT
