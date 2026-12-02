# Space-journey portfolio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the static portfolio to Mẫu 1's look and put a scroll-driven 3D space journey with a moving solar system behind it.

**Architecture:** `index.html` keeps rendering content from `assets/content.js` (VI/EN). A fixed `<canvas id="space">` is driven by an ES module `assets/space.js` (vendored Three.js). Pure math lives in `assets/space-math.js` and is checked by a Node script. GSAP/ScrollTrigger (already vendored) provide scroll progress per section.

**Tech Stack:** HTML/CSS, vanilla JS, Three.js r183 (vendored), GSAP + ScrollTrigger (vendored), Node ≥18 for the math check.

**Spec:** `docs/superpowers/specs/2026-12-02-space-portfolio-design.md`

## Global Constraints

- No build step; everything served as static files; `CNAME` untouched.
- All libraries self-hosted under `assets/vendor/`; no CDN at runtime.
- All visible text from `CONTENT[lang]` / `data-t`; no new claims or numbers.
- No black hole, Coding Stats, Encryption, loading screen, music.
- DPR cap 1.5 desktop, 1.25 lite; lite tier = ≤900 px or `(pointer: coarse)`.
- Auto-downgrade when mean frame time over ~2 s > 22 ms; never upgrade back.
- `prefers-reduced-motion`: one static Hero frame, no loop.
- No WebGL / module error: canvas hidden, CSS gradient, content fully usable.

## Review Focus

1. Language switch / `<details>` open changes page height → camera must stay synced to the section on screen (ScrollTrigger refresh after render()).
2. Deep link / reload mid-page (`#awards`) → camera starts at that station, not flies from Hero.
3. Resize / rotate phone → renderer + cameras resize, no stretched canvas.
4. Very long visit (tab left open) → trails and positions stay bounded (no drift, no unbounded arrays).
5. Old browser without `backdrop-filter` → panels still opaque enough to read (fallback background).

---

### Task 1: Vendor libraries + pure math with checks

**Files:**
- Create: `assets/vendor/three.module.min.js`, `assets/vendor/three.core.min.js` (from npm `three@0.183.x` `build/`)
- Create: `assets/space-math.js`
- Test: `tests/space-math.test.mjs`

**Interfaces — Produces (all named exports of `assets/space-math.js`):**
- `PLANETS: Array<{name, aAU, periodYears, tiltDeg, dayHours, radius, kind:'rock'|'gas'|'ice'|'earth', colors:string[], ring?:true}>` Mercury→Neptune with real a, period, tilt, sidereal day (negative = retrograde: Venus −5832.5 h, Uranus −17.2 h).
- `displayRadius(aAU:number, k=6, p=0.42): number` → `k * aAU ** p`
- `orbitAngle(periodYears, tSec, yearSeconds=20, phase=0): number` → radians, `phase + 2π * tSec / (periodYears*yearSeconds)`
- `spinAngle(dayHours, tSec, yearSeconds=20): number` — clamped so |rev/s| ∈ [0.05, 0.6]; sign kept.
- `smoothstep(x): number` on [0,1], clamped.
- `interpKeyframes(frames:{pos:[x,y,z],look:[x,y,z],dim:number}[], i:number, f:number)` → blended frame between `frames[i]` and `frames[i+1]` with `smoothstep(f)`; clamps i to last.
- `nextTier(tier:0|1|2|3, meanMs:number): number` → `meanMs > 22 ? min(tier+1, 3) : tier`.

- [ ] **Step 1: Download three r183 + simple-icons via `npm pack` into the scratchpad, copy `build/three.module.min.js` and `build/three.core.min.js` into `assets/vendor/`.** Check: `head -c 200 assets/vendor/three.module.min.js` shows the MIT header and `import ... "./three.core.min.js"`.
- [ ] **Step 2: Write `tests/space-math.test.mjs`** using `node:assert`:
  - `displayRadius(1) === 6`; `displayRadius(30.07) > displayRadius(5.2)`; ratio Neptune/Mercury < 10.
  - `orbitAngle(1, 20) ≈ 2π`; Mercury angle at t=20 ≈ 2π/0.2408.
  - `spinAngle(-5832.5, 1) < 0`; `|spinAngle(9.9, 1)| ≤ 2π*0.6 + 1e-9`.
  - `smoothstep(-1)===0`, `smoothstep(0.5)===0.5`, `smoothstep(2)===1`.
  - `interpKeyframes(F,0,0)` deep-equals F[0]; `(F,0,1)` equals F[1]; `(F,99,0.3)` equals last.
  - `nextTier(0,30)===1`, `nextTier(3,30)===3`, `nextTier(1,10)===1`.
  - `PLANETS.length===8`, Saturn has `ring`, Uranus `tiltDeg≈97.8`.
- [ ] **Step 3: Run `node tests/space-math.test.mjs`** → fails (module missing).
- [ ] **Step 4: Implement `assets/space-math.js`.**
- [ ] **Step 5: Run again** → prints `ok`, exit 0.
- [ ] **Step 6: Commit** `feat: vendor three.js and add space math with checks`.

### Task 2: Scene — starfield, galaxy, Sun, planets, ring, trails

**Files:**
- Create: `assets/space.js`
- Modify: `index.html` (add `<canvas id="space" aria-hidden="true">` first in body, CSS for it, `<script type="module" src="assets/space.js">`, import map not needed: relative import `./vendor/three.module.min.js`)

**Interfaces:**
- Consumes: Task 1 exports.
- Produces: `window.__space = { setStation(i:number, f:number), setDim(d:number), ready:boolean }` used by Task 3; until Task 3 lands, camera sits at station 0.

- [ ] **Step 1: Starfield pass** exactly as spec (1,667 pts, r 1.2, size 0.002, group rotZ π/4, rot x −=dt/10, y −=dt/15, own camera z=1). Renderer `autoClear=false`; frame: clear → stars → clearDepth → journey.
- [ ] **Step 2: Journey scene:** galaxy particles (lite: half), Sun (shader noise desktop / static texture lite + additive glow sprite + PointLight), planets via procedural `CanvasTexture` (512/256), axial tilt via parent group, spin via `spinAngle`, orbit via `orbitAngle` + `displayRadius`, Saturn `RingGeometry` band texture.
- [ ] **Step 3: Trails (desktop tier 0 only):** per planet `Float32Array` ring buffer (N=160), each frame push current Sun-relative position and shift every stored point by `-drift*dt` along the drift axis; draw as `Line` with per-vertex alpha fade, additive.
- [ ] **Step 4: Loop + resilience:** pause on `visibilitychange`; resize handler; FPS sampler → `nextTier` downgrades (0 trails off → 1 DPR 1 → 2 galaxy halved → 3); reduced motion → render once; WebGL/`import` failure → `document.documentElement.classList.add('no-space')`.
- [ ] **Step 5: Verify in Chrome** (local static server, `python -m http.server`): planets visibly orbit and spin, Saturn ring, helix trails, starfield rotates, no console errors. Screenshot.
- [ ] **Step 6: Commit** `feat: 3D space scene with moving solar system`.

### Task 3: Scroll-driven camera journey

**Files:** Modify `assets/space.js`, `index.html` (inline script).

**Interfaces:** Consumes `window.__space.setStation`. Station order = `['top','about','work','awards','stack','contact']`.

- [ ] **Step 1:** In `space.js` define 6 keyframes (Sun-relative) per spec table: 0 far wide + galaxy; 1 dive (system fills view); 2 low over orbital plane, `look` tracks along the planets as f advances; 3 around Saturn (look = Saturn's live position); 4 pull back, `dim` 0.6; 5 very far, `dim` 0.3. Camera eases to target with factor 0.06; mouse parallax ±2 on fine pointers.
- [ ] **Step 2:** In `index.html`, after `render()`, create one ScrollTrigger per section (`start:'top center', end:'bottom center'`) whose `onUpdate`/`onEnter` calls `__space.setStation(i, self.progress)`; call `ScrollTrigger.refresh()` after every `render()` (language switch) and on `<details>` `toggle`. On load, set camera directly (no ease) to the station of the section in view (deep link).
- [ ] **Step 3:** Reading dim: while a section's progress ∈ [0.15, 0.85] scene `dim` lerps to keyframe dim × 0.6 (40% darker).
- [ ] **Step 4: Verify in Chrome:** scroll top→bottom at 1440 px: each section shows its station; reload at `#awards` starts at Saturn; switch VI↔EN mid-page stays synced.
- [ ] **Step 5: Commit** `feat: scroll-driven camera journey`.

### Task 4: Mẫu 1 restyle, About section, icon grid

**Files:** Modify `index.html`, `assets/content.js`; Create `assets/icons/*.svg`; Delete `galaxy.html`.

- [ ] **Step 1: Style tokens:** `--bg:#030014`, accents purple `#7042f8`/`#a78bfa` → cyan `#22d3ee`; headings gradient purple→cyan; glass panels `rgba(3,0,20,.55)` + `backdrop-filter:blur(14px)` + 1px `#7042f88b` border + soft glow; `@supports not (backdrop-filter:blur(1px))` → `rgba(3,0,20,.88)`. Welcome-box pill eyebrow like Mẫu 1. Remove `.bg`, `.bg-grid`.
- [ ] **Step 2: Hero:** eyebrow pill (typed), name, tagline (`tagline` key), `heroKeys`, CTAs; centred-left like Mẫu 1; portrait/about removed from hero.
- [ ] **Step 3: `#about`:** new section after hero — glass card with `#hero-about` paragraphs + edu line, portrait framed with glow, contact list; head label uses existing `aboutTitle`; nav "About" → `#about`.
- [ ] **Step 4: Icon grid:** add `ICON` map in `content.js` (item → svg filename) for items with a real logo; copy those Simple Icons SVGs to `assets/icons/`; render tile (icon tinted white, name under, glow on hover) else chip; groups keep labels. Both langs.
- [ ] **Step 5:** Projects, awards, contact as glass cards; GSAP reveals slide-in left/right + fade (skip under reduced motion).
- [ ] **Step 6:** `git rm galaxy.html`.
- [ ] **Step 7: Verify in Chrome** at 1440 and 390 px, VI and EN: everything readable over the scene, nav works, CV links, awards carousel, no console errors.
- [ ] **Step 8: Commit** `feat: Mẫu 1 restyle, About with portrait, tech icon grid`.

### Task 5: Fallbacks + final review

- [ ] **Step 1:** Chrome checks: emulate reduced motion (static frame), force `no-space` (delete WebGL via `HTMLCanvasElement.prototype.getContext` override before load) → gradient + content, narrow viewport lite tier (no trails).
- [ ] **Step 2:** `node tests/space-math.test.mjs` passes.
- [ ] **Step 3:** Dispatch a fresh reviewer agent on the whole diff vs spec; fix confirmed findings; commit.
