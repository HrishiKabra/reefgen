# Decisions

One line per non-obvious technical choice and why.

- **WebGPURenderer with automatic WebGL2 fallback** instead of two renderer code paths — three's `WebGPURenderer` picks a WebGL2 backend itself when `navigator.gpu` is absent, so one renderer + node-material system covers both Chrome and older Safari.
- **mulberry32 + per-subsystem forked streams** (`forkRng(seed, label)`) — adding randomness to one subsystem (e.g. fish in M4) must never shift another's output (e.g. terrain), or seed links would break between versions.
- **CPU-displaced seabed (256² plane, one draw call)** instead of GPU heightfield — terrain is static, so paying ~65k vertex displacements once at load is free at runtime and gives us a CPU-side `heightAt(x, z)` for coral placement in M2.
- **Value noise over simplex for terrain** — sand dunes don't need gradient-noise quality; value noise is shorter, fully seeded, and visually fine at 5 octaves.
- **Pixel ratio capped at 1.5** — the 60fps budget is specified at 1x; capping DPR keeps retina displays from quadrupling fragment load while still looking crisp.
- **Memorable word-pair seeds** (`coral-drift-407`) instead of raw integers — seeds are shareable URLs, so they should be human-readable.
- **L-system modules as objects, not strings** (`{sym, p: number[]}`) — parametric rules need numeric params; objects skip the parse step and keep rules as plain functions.
- **Radius taper lives on turtle state** (×fTaper per step, ×branchTaper per `[`, floored at rTip) rather than in rule params — taper falls out of the walk naturally and species only tune three numbers.
- **Tropism as a turtle mode switched by a `T` symbol** — staghorn bends every step toward world-up (light), table plates bend toward the horizontal projection of their own heading (+faint curl); one mechanism covers both morphologies.
- **One InstancedMesh per species, one shared tapered unit cylinder (6 radial segs)** — entire reef in 2 coral draw calls; per-instance non-uniform scale (r, len, r) does the shaping.
- **Per-colony forked RNG streams keyed `coral:<species>:<placementIndex>`** — colonies reproducible in isolation; tuning one species never reshuffles another. Verified by hashing instance buffers across reloads.
- **Patchy placement = dart-throwing × low-frequency noise gate** — a single `ValueNoise2D` acceptance mask makes thickets and sand channels; cheaper and more controllable than clustering algorithms.
- **Runtime per-colony LOD deferred to M6** (per the milestone plan) — M2 ships ~16k instances ≈ 1M tris, measured 60fps; instance budget enforced by colony count instead.
- **Sea fans: space colonization with attractors in a curled sheet** — dI=0.14/dK=0.04/step=0.04 (dK≈step, dI≈3.5·dK gives reticulate lattice, not Y-sticks); planarity from sheet-confined attractors + out-of-plane growth damped ×0.4.
- **All gorgonians face one per-seed current azimuth (±15°)** — real fans grow perpendicular to flow; coherent facing makes the reef read as having a current.
- **Sea fan radii via pipe model (Murray, n=2)** — leaves 6mm, parent = √(Σ children²); taper falls out of tree topology, no tuning.
- **Massive corals = 5 pre-displaced icosphere variants, one InstancedMesh each** — per-colony displacement would break instancing; 5 variants × random yaw/scale/color reads as unique heads at 5 draw calls.
- **Soft-coral sway in the vertex stage (TSL positionNode)** — local-space sine offsets weighted by y², phase from hash(instanceIndex); amplitude is in tube-radius units since positionNode precedes the instance matrix (thicker tubes sway further — looks natural, zero per-frame CPU).
- **Bleaching = CPU lerp of stored pristine instance colors** (×per-species susceptibility, fans 0.35) — ~10k color lerps sub-ms, no shader uniforms, no rebuild, backend-agnostic; slider just calls setBleaching(t) in M5.
- **Species mix picked with a single rng draw** — placement positions stay seed-stable across milestones even as the species list grows (assignments do reshuffle; acceptable pre-v1).
- **Boids on the CPU, not GPU compute** — ~150 fish ≈ a few thousand ops/frame (≲0.5ms); TSL compute wouldn't run on the WebGL2 fallback and would force a second sim path. Rendering stays instanced; tail wiggle is vertex-shader TSL.
- **Coral avoidance via a baked 64×64 clearance heightfield** — terrain + per-species bounding cylinders splatted from the 70 placements; fish make 3 O(1) bilinear probes/frame (self + 0.4s/1.0s look-ahead) instead of testing 10k instances. Audited: 0 violations after settling.
- **Solitary patrol = seeded closed Catmull-Rom loop with waypoints lifted above clearance at bake time** — the path is collision-free by construction; runtime just follows it.
- **Particles are merged triangle meshes animated in positionNode, not THREE.Points** — WebGPU caps point primitives at 1px; per-vertex origin/seed attributes + time-based wrap/rise in TSL = zero CPU/frame, one draw call each.
- **Marine snow drifts along the same forkRng(seed,'current') azimuth the sea fans face** — one prevailing current for the whole scene.
- **Seeded = populations and spawn tableau, not trajectories** — school counts/sizes/colors/spawns and the patrol loop hash identically across reloads; live-sim positions thereafter depend on frame timing (verified via spawnHash).
- **Caustics = analytic interference pattern in emissiveNode, world-space, normal-gated** — no texture, no render pass; lands on seabed AND coral tops via clamp(normalWorld.y)²; scrolls with the per-seed current. Measured cost: 0 fps. First pass was 14m-wavelength washout — retuned to ~2–4m filaments at pow 5.
- **God rays = instanced additive cones, not post-process** — sun is overhead/off-screen so radial-blur scattering would vanish at typical angles; 10–14 seeded shafts aligned to SUN_DIRECTION, fog:false, opacity = vertical fade × slow pulse × pow(|normalView.z|,1.6) silhouette fade (kills hard cone rims). Measured cost: 0 fps.
- **Photo mode renders at 2× pixel ratio then canvas.toBlob in the same task** — WebGPU present completes before JS resumes, so no preserveDrawingBuffer dance; verified 2400×1424 PNG download named after the seed.
- **Screensaver = parametric orbit (θ=0.03t, breathing radius/height), pointerdown hands back to OrbitControls** with target re-synced to avoid a view jump; GUI checkbox stays in sync via onAutoExit.
- **Per-colony LOD = instance-buffer repacking by colony block + ellipsoid imposters** — colonies share one InstancedMesh, so LOD packs near colonies' blocks to the buffer front (count = packed) and gives each far colony one 20-tri tinted blob; hysteresis 25/28m kills popping; repacks are TypedArray.set copies, only on membership change. Verified: −60% triangles at a pulled-back view, hashes unchanged when all-near.
- **Massive + soft corals exempt from LOD** — audit: ~20k tris combined (already imposter-grade) vs ~370k in the three segment species; LODing them adds draw calls for no measurable win.
- **Bleaching moved into the LOD managers for segment species** — the packer owns the color buffers, so the slider lerps colony blocks then repacks; massive/soft keep the direct buffer lerp.
- **Deploy = GitHub Pages via Actions with vite base './'** — path-relative bundle works from the /reefgen/ subpath; seed URLs are query strings, untouched by the base path.
