# Portfolio "space journey" — design

Date: 2026-12-02 · Owner: Nguyễn Mạnh Hiệp · Status: approved 2026-12-02

## Intent

Restyle nguyenmanhhiep.info to the look of **Mẫu 1** (github.com/8ernity/PORTFOLIO,
live portfoliox-tau.vercel.app) and replace its static background with a scroll-driven
**camera journey through space** like **Mẫu 2** (github.com/Your-Portfolios/portfolio,
live portfolio-coral-five-99.vercel.app). The centrepiece is a **3D solar system that
actually moves**: planets spin on their own (tilted) axes and orbit the Sun at true
relative speeds, leaving glowing helix trails like Mẫu 1's hero.

Audience: **both recruiters and clients**. Both must grasp what Hiep builds within
seconds and reach Contact / CV without effort. The space effect is atmosphere, never an
obstacle.

## Goals

- Mẫu 1 visual style: deep purple-black, purple→cyan gradients on headings, glass cards
  (blur + thin glowing border), glow on hover, fade/slide-in on scroll.
- Mẫu 1 starfield kept as-is in feel: a sphere of small white points slowly rotating,
  fixed behind the whole page.
- Scroll-driven camera journey, 6 stations (below), smooth, eased.
- Real-feeling 3D solar system (Option C): textured spheres, axial spin, orbital motion,
  Saturn ring, glowing trails.
- New **About** section with portrait (Mẫu 1 layout: text card left, framed photo right).
- **Tech stack becomes an icon grid** (Mẫu 1 "Skills" style).
- Keep everything that exists today: VI/EN switch, all data in `assets/content.js`,
  project cards with problem/result/details, awards carousel, CV downloads, contact.

## Non-goals

- No black hole (removed by owner).
- No Coding Stats, no Encryption block, no loading screen, no background music,
  no custom cursor replacement (existing `#glow` stays).
- Planets are **not** clickable / not mapped to projects (owner chose A). Projects stay as
  readable cards.
- No framework migration, no build step.

## Anti-goals (failure even if it "works")

- Text hard to read over the scene (Mẫu 2's nebula problem).
- Scene out of sync with the section being read.
- Laggy scroll or hot phone; page unusable without WebGL.
- Fabricated content: no new claims, numbers or projects beyond `content.js`.

## Constraints

- Static site, no build. Deploys as today (GitHub Pages + `CNAME`).
- Libraries self-hosted in `assets/vendor/` (GSAP + ScrollTrigger already there).
- Must stay bilingual; all visible strings come from `CONTENT[lang]` / `data-t`.
- Accessibility basics: `prefers-reduced-motion`, focus styles, alt text, tap targets
  (existing `--tap:44px`).

## Approaches considered

1. **Static HTML + vanilla Three.js** — *chosen.* Same Three.js that React Three Fiber
   wraps, so no effect is lost; Framer Motion reveals are reproduced with GSAP. No
   rewrite, no build, deploy unchanged. Cost: scene code is hand-written (one scene, so
   small).
2. Vite + React + React Three Fiber — easy to copy sample code, but rewrites the whole
   page and `content.js` into components and adds a build + new deploy, only for a
   background.
3. Next.js like Mẫu 1 — works on GitHub Pages via `output:'export'` + unoptimized images
   + a GitHub Action, but adds a build and a rewrite for no extra effect on a one-page
   static site.

Owner picked 1 after confirming it does not reduce effects.

## Decided by the owner

- Audience: recruiters and clients.
- Style from Mẫu 1; add About-with-portrait and icon grid; drop Coding Stats, Encryption.
- Solar system Option C: real 3D (spin + orbit + tilt + Saturn ring) **plus** Mẫu 1
  glowing trails.
- Planets decorative (A); `galaxy.html` removed.
- Journey (6 stations), in page order:

| # | Section | Camera / scene |
|---|---------|----------------|
| 1 | Hero `#top` | Wide view: starfield + a distant spiral galaxy; the solar system is a bright point at centre |
| 2 | About `#about` | Camera dives in; solar system fills the view, spinning |
| 3 | Work `#work` | Camera close to the orbital plane, gliding past planets one by one |
| 4 | Awards `#awards` | Camera swings around Saturn and its ring |
| 5 | Stack `#stack` | Pulls back; icon grid over a dimmed solar system |
| 6 | Contact `#contact` | Pulls far away; the whole system shrinks to one star |

## Design

### Page structure (`index.html`)

- Header bar unchanged in function (links + VI/EN), restyled glass. Add an **About** link;
  "Contact" and CV stay reachable from the bar at all widths.
- `#top` Hero: eyebrow (typed), name (split-char animation kept), tagline, `heroKeys`
  line, CTA buttons.
  Portrait and about-text **move out** of the hero.
- `#about` new section: glass card with `CONTENT.about` paragraphs + education line
  (existing `eduSchool` / `eduDegree` / `eduYears` keys),
  framed portrait (`assets/portrait/nguyen-manh-hiep-portrait.jpg`) with glowing border.
- `#work`, `#awards`: same markup/data, restyled as glass cards.
- `#stack`: icon grid (below).
- `#contact` + footer: same data, restyled.
- Remove `.bg` blobs and `.bg-grid`; the canvas replaces them. Remove `galaxy.html`.

### Readability rule

Every content block sits on a glass panel (`background: rgba(3,0,20,.55)` +
`backdrop-filter: blur`), so text never sits directly on particles. The scene's brightness
is also lowered by ~40% while a section's content is centred in the viewport.

### Icon grid (`#stack`)

- Keep the four `CONTENT.stack` groups and labels.
- Items that have a recognisable logo render as a logo tile (icon + name below, glow on
  hover); items without one (e.g. "Prompt design", "RAG (pgvector)") render as the
  current text chip, inside the same group.
- Icons: Simple Icons SVGs (CC0), self-hosted in `assets/icons/`. A small map
  `ICON[itemName] = 'file.svg'` in `content.js`; missing key → chip. Both languages share
  the map (item names are the same or mapped explicitly).

### Scene (`assets/space.js`, ES module, `assets/vendor/three.module.min.js`)

One fixed full-screen `<canvas id="space">` behind content (`z-index` under `.wrap`,
`pointer-events:none`). One `WebGLRenderer`, two passes per frame:

1. **Starfield pass** (Mẫu 1 faithful): own camera at z=1, ~1,700 points uniformly in a
   sphere r=1.2, size ~0.002 with attenuation, white; group rotated π/4 on z; rotation
   x −= dt/10, y −= dt/15. Independent of scroll — this is the "unchanged" sky.
2. **Journey pass**: main scene + scroll camera, rendered on top with depth cleared.

Journey scene contents:

- **Distant galaxy**: particle spiral (few arms, purple/cyan core), far from the Sun,
  visible mainly at stations 1 and 6.
- **Sun**: emissive sphere with animated surface noise + additive glow sprite; point
  light at its centre.
- **Planets** Mercury→Neptune: `SphereGeometry`, procedural `CanvasTexture`s (rocky noise
  for terrestrial, latitudinal bands for gas giants, Earth with blue/green/cloud layer).
  Real values, compressed for display:
  - orbital period ratio (Earth year = `YEAR_SECONDS`, default 20 s),
  - axial tilt (e.g. Earth 23.4°, Uranus 97.8°, Venus 177.4° → retrograde spin),
  - sidereal spin ratio, but clamped to a visible range,
  - distance `r_display = r_AU ^ 0.42 * k` (Mẫu 1's squeeze), sizes not to scale.
  Comment in code names what is real and what is squeezed.
- **Saturn ring**: `RingGeometry` + radial band texture, tilted with Saturn.
- **Trails** (Mẫu 1 look): the Sun drifts slowly along one axis and the solar-system group
  moves with it; each planet keeps a ring buffer of recent world positions drawn as an
  additive line fading to the tail → helix wakes. Camera targets are relative to the Sun.
  *Builder's call:* the drift is never applied to the world. Everything (Sun, planets,
  galaxy, camera keyframes) lives in a Sun-relative frame; each frame the stored trail
  points are shifted backward by `drift * dt`. Same helix look, nothing drifts apart
  over time, no looping needed.
- Lighting: Sun point light + faint ambient so night sides stay visible.

### Scroll → camera

- Each station has a keyframe `{pos, look, dim}` relative to the Sun.
- Keyframe progress is anchored to **section positions** (ScrollTrigger per section,
  `scrub`), not fixed percentages, so the camera stays in sync when content height
  changes (language switch, `<details>` opening). Recompute on `ScrollTrigger.refresh`.
- Between keyframes: smoothstep on position, slerp-like lerp on look target; camera
  eases toward target each frame (damping ~0.06, as Mẫu 2) + subtle mouse parallax on
  fine pointers.

### Performance & fallbacks

- `devicePixelRatio` capped at 1.5 (1.25 on ≤900 px).
- Target floor (owner): **mid-range Android** (2–3-year-old Samsung A / Redmi) must scroll
  smoothly.
- ≤900 px or coarse pointer = "lite" tier: fewer galaxy particles, 256 px planet textures
  (512 desktop), **no trails, no animated Sun noise** (static texture). Journey, spin and
  orbits still run.
- Auto-downgrade: if the average frame time over ~2 s exceeds ~22 ms, drop one tier
  (trails off → lower DPR to 1 → halve galaxy particles). Never upgrade back mid-visit.
- Pause the loop when the tab is hidden.
- `prefers-reduced-motion`: no camera flight, no rotation; render one static frame
  (Hero view) and stop.
- No WebGL / module load failure: canvas hidden, CSS dark gradient background; page fully
  usable (content does not depend on the scene).

### Motion (GSAP, existing)

Keep existing reveals (`data-reveal`, magnet buttons, name stagger, typed eyebrow);
retune to Mẫu 1 feel: slide-in from left/right + fade for section heads and cards.

## Files

- `index.html` — restructure sections, Mẫu 1 styling, remove blob/grid background,
  add `<canvas id="space">` + `<script type="module" src="assets/space.js">`.
- `assets/content.js` — add `ICON` map; strings for the About heading if missing.
- `assets/space.js` — new: scene, planets, trails, scroll camera.
- `assets/space-math.js` — new: pure functions (orbit position, display radius,
  keyframe interpolation) so they can be checked without a browser.
- `tests/space-math.test.mjs` — new: `node tests/space-math.test.mjs` asserts the math.
- `assets/vendor/three.module.min.js` + `three.core.min.js` — vendored Three.js
  (r183, MIT; the module build imports the core file).
- `assets/icons/*.svg` — Simple Icons (CC0).
- delete `galaxy.html`.

## Verification

- `node tests/space-math.test.mjs` passes.
- In Chrome, at 1440 px and 390 px: scroll top→bottom, each station matches its section,
  text readable everywhere, VI/EN switch keeps sync, reduced-motion and no-WebGL fallbacks
  work, no console errors.

## As built (2026-12-03), superseding the parts above where they differ

Decided with the owner during review; the code is the reference, this is the map.

**Sky and galaxy (real data, drawn in code)**
- Background sky: ESA Gaia all-sky map reprojected to the galactic frame (`assets/sky/milkyway-*.webp`,
  black point lowered for depth) on a sphere that follows the camera.
- Stars: the HYG v4.1 catalogue (`assets/sky/stars.bin`) as a point shader with real
  positions, magnitudes and B-V colours; they twinkle and the brightest get diffraction spikes.
  Hovering a named bright star shows its name and distance (`stars.json`); no hint line in the page.
- Contact: the Milky Way seen face-on (NASA/JPL-Caltech/R. Hurt illustration, `galaxy-*.webp`) plus
  points sampled from it; the Sun is a small twinkling glint in it. On wide screens the view turns so
  the spiral sits in the right half, beside the contact text.
- Warp field: a box of 3D stars wrapping round the camera; scrolling streaks them radially (tails capped).
- The old Mẫu 1 starfield pass and the planet helix trails are removed.
- Credits for Gaia (CC BY-SA 3.0 IGO), HYG (CC BY-SA 4.0) and R. Hurt are in the footer.

**Readability** replaces glass panels: content sits on the open sky with a soft radial shade and
text shadow (`.open`). Paragraphs are justified.

**Sections**
- Hero line (VI): "Tôi xây sản phẩm web chạy thật cho doanh nghiệp, phần lớn là tự động hoá nghiệp vụ
  và đưa LLM, AI agent vào quy trình làm việc hằng ngày." EN as worded by the owner.
- About: text left, portrait right; three paragraphs (real-sky note and astronomy, how I build, what a
  good system is). The camera puts the solar system small in the top-right corner, above the portrait.
- Work: a project constellation (one star per project). Hover/focus previews a card in the left column;
  click (star, cover or "View details") opens a two-pane popup: screen gallery left, story right
  (Problem / Solution / Result summary, data flow, role, stack, then the full write-up folded).
  Only live-demo links are shown; no GitHub or private-repo line.
- Feature screens in `assets/shots/<project id>/n.webp`: from the repo's screenshots (ASC Farm, Notarex,
  SenAI), the public landing page (SmartSale) and the real Ely dashboard on a fake demo ledger.
  No real customer or company data; projects without safe screens show their cover only.
- Awards: carousel images fill a 3:2 frame, no border or letterbox.
- Stack: every item with a logo (now including ChatGPT/OpenAI) in the pyramid, the rest as one line.
- Contact: title, line, Email/CV buttons, then Phone / LinkedIn / GitHub rows; on desktop it and the
  footer fit the last screen exactly. No slide-in reveal there.

**Behaviour**
- "Take the tour" button: glides section to section like a mouse-wheel flick (1.4-2 s), stops 2 s at
  each; wheel, touch or keys stop it.
- Viewport-height changes (window resize, DevTools, infobars) keep the reader at the same place in the
  current section, so the camera does not fly off on its own.
- Motion is on for every visitor (the owner's call, 2026-12-03: the system `prefers-reduced-motion` setting is not
  followed). A small "Motion" switch bottom-left turns it off: remembered in `localStorage`, applied as
  `html.calm` before first paint, and the scene then renders a still frame.

## Owner guidance for the build

"I like Mẫu 1's design, without the black hole. I like the solar system and want to see it
move. Content comes from my portfolio. Add whatever is needed to make it complete and
beautiful." A separate agent reviews the work; no need to ask the owner again.

## Left to the builder

Exact colours/glow strengths, texture-generation details, keyframe coordinates, particle
counts within the limits above, which stack items get an icon (only real logos).
