# Reefgen — Procedural Coral Reef Generator

## What this is
A browser-based procedural coral reef generator. Every seed grows a unique, scientifically-plausible reef in real time: coral colonies grown via L-systems and space colonization, a noise-sculpted seabed, schooling fish (boids), volumetric god rays, animated caustics, and marine-snow particles. No backend, no API calls — a pure static site deployable to GitHub Pages/Vercel.

Built by Hrishi Kabra (PADI Master Scuba Diver — coral morphology accuracy matters to me; when in doubt about how a coral grows, ask or look at real Indo-Pacific reference genera).

## Tech stack
- TypeScript + Vite
- Three.js with WebGPURenderer, falling back to WebGL2 if WebGPU is unavailable
- lil-gui for the control panel
- No other heavy dependencies without asking first
- Deploy target: static hosting (GitHub Pages)

## Hard requirements
- 60 fps on an Apple Silicon MacBook Air at 1x pixel ratio with the default reef
- Deterministic seeded generation: same seed → identical reef. Seed lives in the URL (?seed=...) so reefs are shareable
- All coral geometry GPU-instanced; per-colony LOD beyond ~25m camera distance
- Works in current Chrome and Safari
- Photo mode: hide UI, press P → downloads a high-res screenshot

## Coral systems (the heart of the project)
Model distinct growth strategies, each mapped to a real morphology:
1. **Branching (Acropora-like staghorn)** — parametric L-system with stochastic rules; branch radius tapers, growth biased upward toward light
2. **Table coral (Acropora table)** — L-system variant that flattens into a horizontal plate after initial vertical growth
3. **Sea fans / gorgonians** — space colonization algorithm grown in a vertical plane, slight curl
4. **Massive corals (Porites/brain-like domes)** — displaced spheres with ridged noise; brain texture via a cheap reaction-diffusion-style pattern in the fragment shader is a stretch goal
5. **Soft corals / anemones** — vertex-shader swaying tubes, cheap and lively

Color palettes: sample from realistic Indo-Pacific reef tones (ochres, pinks, purples, greens) with an optional "bleached" palette slider for a conservation-storytelling mode.

## Scene & atmosphere
- Seabed: FBM noise heightfield with sandy ripples (normal-mapped), scattered rocks/rubble
- Water: depth-based exponential fog tinted blue-green; surface plane viewed from below with animated normals
- God rays: volumetric light shafts from the surface (post-process or geometric cone approximation — pick the cheaper one that looks good)
- Caustics: animated procedural caustic pattern projected onto seabed and coral tops
- Particles: marine snow drifting with slight current; small bubble streams
- Fish: 2–3 boid schools with obstacle avoidance around coral; one larger solitary fish that patrols

## UI / controls (lil-gui)
- Seed input + "New Reef" button
- Coral density, species mix sliders
- Time-of-day / sun angle
- Bleaching slider
- Camera: orbit controls + a slow auto-drift "screensaver" mode

## Milestones — work one at a time, get sign-off before the next
- **M1:** Vite + TS + Three.js scaffold, seabed terrain, fog, basic lighting, orbit camera. Deployable skeleton
- **M2:** Branching + table coral L-systems, instanced rendering, seeded placement on terrain
- **M3:** Sea fans (space colonization), massive corals, soft corals, palette system
- **M4:** Fish boids, marine snow, bubbles
- **M5:** Caustics, god rays, photo mode, screensaver drift, bleaching slider
- **M6:** Performance pass (instancing audit, LOD, draw-call count), README with GIFs, deploy

## Working style
- After each milestone: run the dev build, verify visually, summarize what was built and current fps before moving on
- Prefer simple, readable implementations over clever ones; comment the growth algorithms well (I want to understand and extend them)
- Keep a DECISIONS.md log: one line per non-obvious technical choice and why
- If a feature threatens the 60fps budget, flag it and propose the cheaper alternative — do not silently ship a slow reef
- Write a tiny seeded PRNG util (mulberry32 or similar) and route ALL randomness through it. Math.random() is banned

## Definition of done (v1)
A stranger opens the URL, sees a beautiful reef at 60fps within 3 seconds, hits "New Reef" five times, shares a seed link, and downloads one screenshot. That's the demo.