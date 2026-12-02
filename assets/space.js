/* Space background: Mẫu 1 starfield + a scroll-driven flight through a moving solar system.
   Loaded as an ES module; if anything here fails the page stays fully usable
   (html.no-space shows the CSS gradient instead). */
import * as THREE from './vendor/three.module.min.js';
import { PLANETS, displayRadius, orbitAngle, spinAngle, interpKeyframes, nextTier,
         journeyAt, isJump } from './space-math.js';

const canvas = document.getElementById('space');
// Reduced motion: keep the slow ambient motion (orbits, spin, star drift) but no camera flight,
// no parallax: the flight is what triggers motion sickness. ?motion=full previews the full journey.
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches && !/motion=full/.test(location.search);
const LITE = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
const SECTIONS = ['top', 'about', 'work', 'awards', 'stack', 'contact'];
const DEG = Math.PI / 180;

// tier 0: everything · 1: no trails · 2: + DPR 1 · 3: + half the galaxy's points. Lite starts at 1.
let tier = LITE ? 1 : 0;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !LITE, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-space');
  throw e;
}
renderer.setClearColor(0x030014, 1);
renderer.autoClear = false;
const baseDpr = Math.min(devicePixelRatio || 1, LITE ? 1.25 : 1.5);
renderer.setPixelRatio(baseDpr);

/* ── helpers ─────────────────────────────────────────────── */
function rng(seed) { // mulberry32
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 3D value noise + fbm, sampled on a cylinder so textures wrap without a seam
function makeNoise(seed) {
  const r = rng(seed), P = new Uint8Array(512), V = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; V[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [P[i], P[j]] = [P[j], P[i]]; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const h = (x, y, z) => V[P[P[P[x & 255] + (y & 255)] + (z & 255)]];
  const s = t => t * t * (3 - 2 * t), l = (a, b, t) => a + (b - a) * t;
  const n3 = (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const u = s(x - X), v = s(y - Y), w = s(z - Z);
    return l(l(l(h(X, Y, Z), h(X + 1, Y, Z), u), l(h(X, Y + 1, Z), h(X + 1, Y + 1, Z), u), v),
             l(l(h(X, Y, Z + 1), h(X + 1, Y, Z + 1), u), l(h(X, Y + 1, Z + 1), h(X + 1, Y + 1, Z + 1), u), v), w);
  };
  return (x, y, z, oct = 4) => { let a = 0, amp = 0.5, f = 1;
    for (let o = 0; o < oct; o++) { a += amp * n3(x * f, y * f, z * f); amp *= 0.5; f *= 2; } return a; };
}
const hex = c => new THREE.Color(c);
function softDot(size = 64, inner = 'rgba(255,255,255,1)') {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/* ── planet textures (procedural, no downloads) ─────────────── */
// Built one per idle slot after the first frame, so startup never blocks on noise.
const idle = window.requestIdleCallback || (fn => setTimeout(fn, 30));
const texQueue = [];
const later = fn => texQueue.push(fn);
function drainTextures() { const fn = texQueue.shift(); if (fn) { fn(); idle(drainTextures); } }
function lazyMap(mat, make) { later(() => { mat.map = make(); mat.color.set(0xffffff); mat.needsUpdate = true; }); return mat; }
const TW = LITE ? 256 : 512, TH = TW / 2;
function planetTexture(p, seed) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data;
  const noise = makeNoise(seed), cols = p.colors.map(hex), tmp = new THREE.Color(), out = { r: 0, g: 0, b: 0 };
  for (let y = 0; y < TH; y++) {
    const v = y / TH, lat = (v - 0.5) * Math.PI;
    for (let x = 0; x < TW; x++) {
      const a = (x / TW) * Math.PI * 2, cx = Math.cos(a) * Math.cos(lat), cz = Math.sin(a) * Math.cos(lat), cy = Math.sin(lat);
      if (p.kind === 'gas' || p.kind === 'ice') {
        const warp = noise(cx * 2, cy * 2, cz * 2, 3) * (p.kind === 'gas' ? 0.9 : 0.3);
        const band = 0.5 + 0.5 * Math.sin((v + warp * 0.08) * (p.kind === 'gas' ? 38 : 14));
        const k = band * (cols.length - 1), i0 = Math.floor(k);
        tmp.copy(cols[i0]).lerp(cols[Math.min(i0 + 1, cols.length - 1)], k - i0);
        if (p.name === 'Jupiter') { // great red spot, southern hemisphere
          const dx = Math.atan2(Math.sin(a - 4.2), Math.cos(a - 4.2)) / 0.32, dy = (v - 0.64) / 0.055;
          const spot = Math.exp(-(dx * dx + dy * dy));
          tmp.lerp(hex('#b5523b'), spot * 0.85);
        }
      } else if (p.kind === 'earth') {
        const n = noise(cx * 2.2, cy * 2.2, cz * 2.2, 5);
        const ice = Math.abs(v - 0.5) > 0.43;
        if (ice) tmp.set('#eef4fb');
        else if (n > 0.53) tmp.copy(cols[1]).lerp(hex('#a08a5a'), Math.min(1, (n - 0.53) * 4));
        else tmp.copy(cols[0]).lerp(hex('#0b2a55'), (0.53 - n) * 1.6);
      } else {
        const n = noise(cx * 3, cy * 3, cz * 3, 5);
        tmp.copy(cols[0]).lerp(cols[n > 0.5 ? 1 : 2], Math.abs(n - 0.5) * 2.2);
      }
      const o = (y * TW + x) * 4;
      tmp.getRGB(out, THREE.SRGBColorSpace); // Color is linear; canvas bytes are sRGB
      d[o] = out.r * 255; d[o + 1] = out.g * 255; d[o + 2] = out.b * 255; d[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function cloudTexture() {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d'), img = g.createImageData(TW, TH), d = img.data, noise = makeNoise(99);
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const a = (x / TW) * Math.PI * 2, lat = (y / TH - 0.5) * Math.PI;
    const n = noise(Math.cos(a) * Math.cos(lat) * 3, Math.sin(lat) * 3, Math.sin(a) * Math.cos(lat) * 3, 5);
    const o = (y * TW + x) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.max(0, n - 0.5) * 600;
  }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 8;
  const g = c.getContext('2d'), r = rng(7);
  for (let x = 0; x < 512; x++) {
    const t = x / 512, gap = t > 0.62 && t < 0.67 ? 0.08 : 1; // Cassini division
    const a = (0.35 + 0.65 * r()) * gap * Math.sin(Math.PI * t) ** 0.6;
    g.fillStyle = `rgba(${215 + r() * 30 | 0},${190 + r() * 30 | 0},${150 + r() * 30 | 0},${a.toFixed(3)})`;
    g.fillRect(x, 0, 1, 8);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* ── pass 2: journey scene (everything Sun-relative) ──────────── */
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(55, 1, 0.1, 9000);
scene.add(new THREE.AmbientLight(0x8899ff, 0.45));
const sunLight = new THREE.PointLight(0xfff1d6, 3.2, 0, 0); scene.add(sunLight);
const dot = softDot();

// Our galaxy, from real imagery, in one galactic frame (x = towards the Galactic Centre, y = North Galactic
// Pole, so l = 90° is -z):
//  - inside: the Gaia DR2 all-sky map (ESA/Gaia/DPAC), reprojected to equirectangular, on a sky sphere
//    that rides with the camera (infinitely far, so it never parallaxes);
//  - outside: R. Hurt's face-on Milky Way (NASA/JPL-Caltech) as the disk, with the Sun (world origin) where
//    the map puts it, ~0.25 of the map below the centre, plus points sampled from the map for depth.
// Flying out at Contact the sky band fades as the disk below takes over: the same thing from two places.
const GAL_S = 3000;                       // map width in world units: the solar system is ~25 across
const SUN_OFF = 0.252;                    // Sun below the map centre, as a fraction of the map width
const galactic = new THREE.Group();
// the frame's tilt to the solar system's plane: chosen so the band crosses the Hero view as it does in the sky
galactic.quaternion.setFromEuler(new THREE.Euler(-0.62, 0.95, 1.05));
scene.add(galactic);
const texLoader = new THREE.TextureLoader();
// the sky has its own pass (before the system) so it can never cover a planet
const skyScene = new THREE.Scene(), skyRoot = new THREE.Group();
skyRoot.quaternion.copy(galactic.quaternion); skyScene.add(skyRoot);
const skyMat = new THREE.MeshBasicMaterial({ color: 0xc0c0c0, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending });
const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 64, 32), skyMat);
skyRoot.add(sky);

// Real stars: the HYG catalogue v4.1 (astronexus, CC BY-SA 4.0), every star to magnitude 7.5 (~26k), each where it
// is in the sky, as bright as it is and coloured by its B-V index (blue-white hot → orange cool). Drawn as round
// glows that twinkle; nearer stars shift more with the pointer (parallax), so the sky has depth.
const starMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uShift: { value: new THREE.Vector2() }, uOpacity: { value: 1 }, uPR: { value: 1 } },
  vertexShader: `
    attribute float aSize; attribute vec3 aColor; attribute float aNear; attribute float aSeed;
    uniform float uTime, uPR; uniform vec2 uShift;
    varying vec3 vColor; varying float vTw; varying float vSpike;
    void main() {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      gl_Position.xy += uShift * aNear * gl_Position.w;
      // scintillation: two beating waves per star, so the flicker never looks like a clean pulse
      float w = sin(uTime * (2.1 + aSeed * 3.3) + aSeed * 50.0) * sin(uTime * (0.7 + aSeed * 1.9) + aSeed * 17.0);
      vTw = 0.62 + 0.38 * (0.5 + 0.5 * w);
      vSpike = clamp((aSize - 7.5) / 6.0, 0.0, 1.0);
      vColor = aColor;
      gl_PointSize = aSize * uPR * (0.8 + 0.25 * vTw) * (1.0 + vSpike * 1.6);
    }`,
  fragmentShader: `
    uniform float uOpacity; varying vec3 vColor; varying float vTw; varying float vSpike;
    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0;
      float d = length(p) * (1.0 + vSpike * 1.6);              // the core keeps its size inside the bigger sprite
      float a = exp(-d * d * 7.0) + 0.35 * exp(-d * 3.5);   // sharp core + soft halo
      a *= smoothstep(1.0, 0.7, d);
      // four-point diffraction spikes, only on the brightest stars, breathing with the twinkle
      float sp = exp(-abs(p.y) * 60.0) * (1.0 - abs(p.x)) + exp(-abs(p.x) * 60.0) * (1.0 - abs(p.y));
      a += vSpike * sp * 0.9 * vTw;
      gl_FragColor = vec4(vColor * a * vTw * uOpacity, 1.0);
    }`,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
const stars = new THREE.Points(new THREE.BufferGeometry(), starMat);
stars.visible = false; stars.renderOrder = 1; stars.frustumCulled = false; skyRoot.add(stars);
const STAR_R = 3000;
let starNames = [];                        // [index, name, light-years] for the brightest named stars
const bvColor = (bv, c) => {               // B-V → rough RGB along the blackbody locus
  const k = [[-0.3, 0.6, 0.72, 1], [0, 0.82, 0.88, 1], [0.6, 1, 0.96, 0.88], [1.2, 1, 0.8, 0.58], [2, 1, 0.62, 0.4]];
  let i = 0; while (i < k.length - 2 && bv > k[i + 1][0]) i++;
  const t = Math.min(1, Math.max(0, (bv - k[i][0]) / (k[i + 1][0] - k[i][0])));
  return c.setRGB(k[i][1] + (k[i + 1][1] - k[i][1]) * t, k[i][2] + (k[i + 1][2] - k[i][2]) * t, k[i][3] + (k[i + 1][3] - k[i][3]) * t);
};
async function loadStars() {
  const [buf, names] = await Promise.all([fetch('assets/sky/stars.bin').then(r => r.arrayBuffer()),
    fetch('assets/sky/stars.json').then(r => r.json())]);
  const n = new DataView(buf).getUint32(0, true), dir = new Int16Array(buf, 4, n * 3);
  const mag = new Uint8Array(buf, 4 + n * 6, n), bv = new Uint8Array(buf, 4 + n * 7, n), nr = new Uint8Array(buf, 4 + n * 8, n);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), near = new Float32Array(n), seed = new Float32Array(n);
  const c = new THREE.Color(), r = rng(11);
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 3; a++) pos[i * 3 + a] = dir[i * 3 + a] / 32767 * STAR_R;
    const m = mag[i] / 25 - 1.5;
    size[i] = Math.min(15, 2 + Math.max(0, 7 - m) * 1.45);                         // brighter = bigger glow
    bvColor(bv[i] / 100 - 0.4, c).multiplyScalar(Math.min(1, Math.max(0.32, Math.pow(10, -0.4 * (m - 4.2)))));
    col.set([c.r, c.g, c.b], i * 3);
    near[i] = nr[i] / 255; seed[i] = r();
  }
  const g = stars.geometry;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aNear', new THREE.BufferAttribute(near, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  starNames = names; stars.visible = true;
}

// Warp field: stars in a box of side WARP_L that wraps around the camera. Scrolling flies the camera through it
// (scroll speed → forward along the view, plus the camera's own moves), so stars rush past and stretch into
// streaks; at rest they are faint dots. In the sky pass, so planets always draw over it.
const WARP_L = 260, WARP_N = LITE ? 1400 : 3600;
const warpUniforms = { uOffset: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uL: { value: WARP_L },
  uOpacity: { value: 1 }, uPR: { value: 1 } };
const warpVS = `
  attribute float aEnd; attribute float aB;
  uniform vec3 uOffset, uVel; uniform float uL, uPR;
  varying float vA;
  void main() {
    vec3 p = mod(position - uOffset + uL * 0.5, uL) - uL * 0.5;     // wrap around the camera
    float d = length(p);
    // tail of the streak trails behind, never longer than half the star's distance (a near star's tail would
    // otherwise swing behind the camera and the line would fold across the screen)
    float vl = length(uVel);
    p -= uVel * aEnd * min(1.0, d * 0.5 / max(vl, 1e-3));
    vA = aB * smoothstep(uL * 0.5, uL * 0.2, d) * smoothstep(1.0, 6.0, d);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(260.0 / -mv.z, 1.0, 5.0) * uPR;
  }`;
const warpGeo = (dup) => {
  const r = rng(21), n = WARP_N * dup, pos = new Float32Array(n * 3), end = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < WARP_N; i++) {
    const x = (r() - 0.5) * WARP_L, y = (r() - 0.5) * WARP_L, z = (r() - 0.5) * WARP_L, br = 0.35 + 0.65 * r() * r();
    for (let k = 0; k < dup; k++) { const j = i * dup + k; pos.set([x, y, z], j * 3); end[j] = k; b[j] = br; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  g.setAttribute('aB', new THREE.BufferAttribute(b, 1));
  return g;
};
const warpMat = (frag) => new THREE.ShaderMaterial({ uniforms: warpUniforms, vertexShader: warpVS, fragmentShader: frag,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
const warp = new THREE.Group(); warp.renderOrder = 2; skyScene.add(warp);
const warpDots = new THREE.Points(warpGeo(1), warpMat(`
  uniform float uOpacity; varying float vA;
  void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * exp(-d * d * 4.0) * vA * uOpacity, 1.0); }`));
const warpLines = new THREE.LineSegments(warpGeo(2), warpMat(`
  uniform float uOpacity; varying float vA;
  void main() { gl_FragColor = vec4(vec3(0.75, 0.8, 1.0) * vA * 0.8 * uOpacity, 1.0); }`));
warpDots.frustumCulled = warpLines.frustumCulled = false;
warp.add(warpDots, warpLines);
const warpPrevCam = new THREE.Vector3(), warpDir = new THREE.Vector3(), warpStep = new THREE.Vector3();
let warpPrevY = scrollY, warpSpeed = 0, warpPrimed = false;
function updateWarp(dt) {
  if (!warpPrimed) { warpPrevCam.copy(camPos); warpPrimed = true; }
  // scroll speed in px/s, eased so a flick decays into a glide
  const sy = scrollY, v = dt > 0 ? (sy - warpPrevY) / dt : 0; warpPrevY = sy;
  warpSpeed += (Math.max(-6000, Math.min(6000, v)) - warpSpeed) * Math.min(1, dt * 3.5);   // eased: streaks grow and fade, no snap
  warpDir.copy(camLook).sub(camPos).normalize();
  // distance flown this frame: the camera's own move (amplified) plus forward travel from the scroll
  warpStep.copy(camPos).sub(warpPrevCam).multiplyScalar(0.7).addScaledVector(warpDir, warpSpeed * 0.06 * dt);
  warpPrevCam.copy(camPos);
  warpUniforms.uOffset.value.add(warpStep);
  const o = warpUniforms.uOffset.value; o.set(((o.x % WARP_L) + WARP_L) % WARP_L, ((o.y % WARP_L) + WARP_L) % WARP_L, ((o.z % WARP_L) + WARP_L) % WARP_L);
  // streak = how far the star moves in ~0.12 s at this speed, capped
  const len = Math.min(WARP_L * 0.18, warpStep.length() / Math.max(dt, 1e-3) * 0.12);
  warpUniforms.uVel.value.copy(warpStep).normalize().multiplyScalar(-len);
  warpLines.visible = len > 0.4;
  warp.position.copy(camPos);
  warpUniforms.uPR.value = renderer.getPixelRatio();
}

// hover a bright star: its name and distance (only over empty sky, never over the page's text)
const tip = document.createElement('div'), tipLabel = document.createElement('span');
tip.className = 'star-tip'; tip.hidden = true; tip.appendChild(tipLabel); document.body.appendChild(tip);
const tipV = new THREE.Vector3();
let tipPt = null;
function starTip() {
  if (!tipPt || !stars.visible || starMat.uniforms.uOpacity.value < 0.5) { tip.hidden = true; return; }
  const pos = stars.geometry.attributes.position, near = stars.geometry.attributes.aNear, shift = starMat.uniforms.uShift.value;
  const w = innerWidth, h = innerHeight;
  let best = null, bd = 18 * 18;
  for (const [i, name, ly] of starNames) {
    tipV.fromBufferAttribute(pos, i).applyMatrix4(skyRoot.matrixWorld).project(cam);
    if (tipV.z > 1) continue;
    const nr = near.getX(i); tipV.x += shift.x * nr; tipV.y += shift.y * nr;   // as the vertex shader does
    const dx = (tipV.x + 1) / 2 * w - tipPt.x, dy = (1 - tipV.y) / 2 * h - tipPt.y, dd = dx * dx + dy * dy;
    if (dd < bd) { bd = dd; best = [name, ly, (tipV.x + 1) / 2 * w, (1 - tipV.y) / 2 * h]; }
  }
  if (!best) { tip.hidden = true; return; }
  const vi = document.documentElement.lang === 'vi';
  tipLabel.textContent = `${best[0]} · ${best[1].toLocaleString(vi ? 'vi' : 'en')} ${vi ? 'năm ánh sáng' : 'light-years'}`;
  tip.style.transform = `translate(${best[2]}px,${best[3]}px)`; tip.hidden = false;
}
if (matchMedia('(pointer: fine)').matches)
  addEventListener('pointermove', e => {
    tipPt = e.target.closest('a,button,img,input,.pcard,.sk,.bar,.awards__viewport') ? null : { x: e.clientX, y: e.clientY };
    if (!tipPt) tip.hidden = true;   // the frame loop re-places it every frame, so it stays on its star as the camera eases
  }, { passive: true });
const diskMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const disk = new THREE.Mesh(new THREE.PlaneGeometry(GAL_S, GAL_S).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), diskMat);
disk.position.set(GAL_S * SUN_OFF, 0, 0); disk.visible = false; galactic.add(disk);
let diskStars = null;                      // built from the map's pixels once it loads
const SKY = LITE ? 2048 : 4096, GAL = LITE ? 1024 : 2048;
function loadSky() {
  texLoader.load(`assets/sky/milkyway-${SKY}.webp`, tx => {
    tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; skyMat.map = tx; skyMat.needsUpdate = true; });
  texLoader.load(`assets/sky/galaxy-${GAL}.webp`, tx => {
    tx.colorSpace = THREE.SRGBColorSpace; diskMat.map = tx; diskMat.needsUpdate = true;
    later(() => { diskStars = sampleDisk(tx.image); galactic.add(diskStars); applyTier(); });
  });
}
// points where the map is bright, coloured by it, scattered thinly above and below the plane (thicker in the bulge)
function sampleDisk(img) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data, r = rng(5), gauss = () => (r() + r() + r() + r() - 2) / 1.15;
  const want = LITE ? 14000 : 40000, cdf = new Float32Array(N * N); let sum = 0;
  for (let i = 0; i < N * N; i++) { const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765; sum += l > 0.12 ? l * l : 0; cdf[i] = sum; }
  const pos = new Float32Array(want * 3), col = new Float32Array(want * 3), tmp = new THREE.Color();
  for (let k = 0; k < want; k++) {
    const t = r() * sum; let lo = 0, hi = N * N - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; }
    const px = (lo % N + r()) / N, py = ((lo / N | 0) + r()) / N;           // 0..1 across the map
    const fromC = Math.hypot(px - 0.5, py - 0.512);
    // map → frame: image up is +x (towards the centre), image right is +z
    const x = (0.5 - py) * GAL_S + GAL_S * SUN_OFF, z = (px - 0.5) * GAL_S;
    const y = gauss() * GAL_S * (0.004 + 0.03 * Math.exp(-fromC * fromC / 0.006));
    pos.set([x, y, z], k * 3);
    tmp.setRGB(d[lo * 4] / 255, d[lo * 4 + 1] / 255, d[lo * 4 + 2] / 255, THREE.SRGBColorSpace);
    col.set([tmp.r, tmp.g, tmp.b], k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 6, map: dot, vertexColors: true, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
}
const galCentre = new THREE.Vector3(GAL_S * SUN_OFF, 0, 0).applyQuaternion(galactic.quaternion);
const galPole = new THREE.Vector3(0, 1, 0).applyQuaternion(galactic.quaternion);
const toSun = galCentre.clone().negate().normalize();

// Sun
const sunMat = LITE
  ? lazyMap(new THREE.MeshBasicMaterial({ color: '#ffb43c' }), () => planetTexture({ kind: 'rock', colors: ['#ffb43c', '#fff1b0', '#ff7a1a'] }, 11))
  : new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main(){ vP = position; vN = normalize(normalMatrix*normal);
          vec4 mv = modelViewMatrix*vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform float t; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
        float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 p = vP*1.6;
          float g = n(p*2.+t*.15)*.5 + n(p*4.-t*.25)*.3 + n(p*9.+t*.4)*.2;
          vec3 c = mix(vec3(1.,.45,.08), vec3(1.,.86,.45), g); c = mix(c, vec3(1.,.97,.85), pow(g,3.));
          float limb = pow(max(dot(vN,vV),0.), .45); gl_FragColor = vec4(c*(.55+.6*limb), 1.); }`,
    });
const sun = new THREE.Mesh(new THREE.SphereGeometry(2.2, 64, 48), sunMat); scene.add(sun);
for (const [s, o, col] of [[11, 0.9, '#ffd27a'], [34, 0.35, '#ff9a3c'], [90, 0.12, '#a78bfa']]) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: col, transparent: true, opacity: o,
    depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(s); scene.add(sp);
}
// fixed screen-size glint: from far away (Hero, Contact) the whole system reads as one star
const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#fff4dc', sizeAttenuation: false,
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
glint.scale.setScalar(0.02); scene.add(glint);

// asteroid belt between Mars and Jupiter
const belt = (() => {
  const n = LITE ? 900 : 1800, r = rng(5), pos = new Float32Array(n * 3);
  const r0 = displayRadius(2.2), r1 = displayRadius(3.3);
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = r0 + (r1 - r0) * r();
    pos.set([Math.cos(a) * d, (r() - 0.5) * 0.35, -Math.sin(a) * d], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: dot, color: 0xb3a89d, transparent: true, opacity: 0.75, depthWrite: false }));
  scene.add(p); return p;
})();

// planets
const J2000 = Date.UTC(2000, 0, 1, 12);
const daysNow = (Date.now() - J2000) / 864e5;
const trailOn = () => tier === 0;
const TRAIL_N = 160, DRIFT = new THREE.Vector3(-0.25, -1, -0.35).normalize(), DRIFT_SPEED = 0.16;

const bodies = PLANETS.map((p, idx) => {
  const r = displayRadius(p.aAU);
  // orbit guide
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 160 }, (_, i) => { const a = i / 160 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r); })),
    new THREE.LineBasicMaterial({ color: 0x8f7cff, transparent: true, opacity: 0.13, depthWrite: false }));
  scene.add(ring);

  const holder = new THREE.Group();          // moves along the orbit
  const tilt = new THREE.Group(); tilt.rotation.z = p.tiltDeg * DEG; holder.add(tilt);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(p.radius, 48, 32),
    lazyMap(new THREE.MeshStandardMaterial({ color: p.colors[0], roughness: 1, metalness: 0 }), () => planetTexture(p, 20 + idx)));
  tilt.add(mesh);
  let clouds = null;
  if (p.kind === 'earth') {
    clouds = new THREE.Mesh(new THREE.SphereGeometry(p.radius * 1.025, 48, 32),
      new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1 }));
    clouds.visible = false;
    later(() => { clouds.material.map = cloudTexture(); clouds.material.needsUpdate = true; clouds.visible = true; });
    tilt.add(clouds);
    const atmo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#5fb4ff', transparent: true, opacity: 0.35,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    atmo.scale.setScalar(p.radius * 3.2); holder.add(atmo);
  }
  if (p.ring) {
    const rg = new THREE.RingGeometry(p.radius * 1.25, p.radius * 2.3, 128, 1);
    const uv = rg.attributes.uv, v3 = new THREE.Vector3();
    for (let i = 0; i < uv.count; i++) { // map radius → u so the band texture runs outward
      v3.fromBufferAttribute(rg.attributes.position, i);
      uv.setXY(i, (v3.length() - p.radius * 1.25) / (p.radius * 1.05), 0.5);
    }
    const rm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: ringTexture(), side: THREE.DoubleSide,
      transparent: true, depthWrite: false, roughness: 1 }));
    rm.rotation.x = -Math.PI / 2; tilt.add(rm);
  }
  scene.add(holder);

  // helix trail (Mẫu 1 look): newest point first, older points pushed back along DRIFT
  const tpos = new Float32Array(TRAIL_N * 3), tcol = new Float32Array(TRAIL_N * 3);
  const base = hex(p.kind === 'earth' ? '#5fb4ff' : p.colors[1]);
  for (let i = 0; i < TRAIL_N; i++) { const k = (1 - i / TRAIL_N) ** 1.6; tcol.set([base.r * k, base.g * k, base.b * k], i * 3); }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending }));
  trail.frustumCulled = false; scene.add(trail);

  const phase = (p.L0deg + 360 * daysNow / (365.25 * p.periodYears)) * DEG;
  // trail spans ~1.2 orbits, but never more than 14 s of history
  const step = Math.min(1.2 * p.periodYears * 20, 14) / TRAIL_N;
  return { p, r, holder, mesh, clouds, trail, tpos, phase, step, acc: 0, filled: false };
});
const byName = Object.fromEntries(bodies.map(b => [b.p.name, b]));

/* ── camera keyframes (Sun-relative) ─────────────────────────── */
const v = (x, y, z) => [x, y, z];
// Contact: above the disk on the Sun's side, looking at the centre, so the spiral fills the view
const GAL_VIEW = galCentre.clone().addScaledVector(galPole, 2600).addScaledVector(toSun, 1300).toArray();
const GAL_LOOK = galCentre.clone().addScaledVector(toSun, 260).toArray();
// Hero: aim left of the Sun so it sits ~45% right of centre on wide screens (the empty side of the
// hero); on portrait screens there is no side, so it stays centred behind the text.
const heroShift = () => { const tanH = Math.tan(27.5 * DEG) * cam.aspect;
  return cam.aspect < 1.1 ? 0 : 41 * 0.45 * tanH; };
const ABOUT_X = 0.66, ABOUT_Y = -72;  // ponytail: tuned by eye at 16:9-21:9
function keyframes(t) {
  const sat = byName.Saturn.holder.position, a = t * 0.04;
  const around = (d, h) => v(sat.x + Math.cos(a + 0.6) * d, sat.y + h, sat.z + Math.sin(a + 0.6) * d);
  return [
    { pos: v(0, 14, 40), look: v(-heroShift(), cam.aspect < 1.1 ? 18 : 2, 0), dim: 1 },  // 1 Hero: whole system, large, right of the name
    // 2 About: system small in the top-left corner, clear of the text column and the portrait (phones: centred)
    { pos: v(0, 30, 95), look: cam.aspect < 1.1 ? v(0, 0, 0) : v(ABOUT_X * 100 * Math.tan(27.5 * DEG) * cam.aspect, ABOUT_Y, 0), dim: 1 },
    { pos: v(0, 30, 95), look: v(cam.aspect < 1.1 ? 0 : heroShift() * 2.3, cam.aspect < 1.1 ? -40 : 4, 0), dim: 1 }, // 3 Work: system small, behind the card column; open sky for the project constellation
    { pos: around(6.5, 2.2), look: v(sat.x, sat.y, sat.z), dim: 1 }, // 4 Awards: around Saturn
    { pos: v(-26, 34, 46), look: v(0, 0, 0), dim: 0.6 },          // 5 Stack: pulled back, dimmed
    { pos: GAL_VIEW, look: GAL_LOOK, dim: 1 },                      // 6 Contact: out of the galaxy, the Sun one star in it
  ];
}

/* ── scroll + pointer ─────────────────────────────────────────── */
const els = SECTIONS.map(id => document.getElementById(id));
let pads = [];   // [paddingTop, paddingBottom] per section; depends only on viewport size
const readPads = () => { pads = els.map(el => { const cs = getComputedStyle(el); return [parseFloat(cs.paddingTop), parseFloat(cs.paddingBottom)]; }); };
function readJourney() {
  const spans = els.map((el, i) => { const b = el.getBoundingClientRect();
    return { start: b.top + pads[i][0], end: Math.max(b.top + pads[i][0] + 1, b.bottom - pads[i][1]) }; });
  return journeyAt(spans, innerHeight / 2);  // viewport-relative: no scrollY read before layout
}
const mouse = { x: 0, y: 0 };
if (matchMedia('(pointer: fine)').matches && !REDUCE)
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; }, { passive: true });

/* ── loop ─────────────────────────────────────────────────────── */
// Size from the canvas's CSS box (100vw x 100vh): on phones the URL bar showing/hiding changes
// innerHeight but not 100vh, so this neither stretches the scene nor reallocates every scroll.
let cw = 0, ch = 0;
function resize() {
  readPads();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h || (w === cw && h === ch)) return;
  cw = w; ch = h;
  renderer.setSize(w, h, false);
  cam.aspect = w / h; cam.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let t = 0, last = performance.now(), snapped = false, raf = 0, dim = 1, prevJ = { i: 0, f: 0 };
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
let sampleT = 0, sampleN = 0, sampleSum = 0;

function applyTier() {
  if (tier >= 2) renderer.setPixelRatio(1);
  if (tier >= 3 && diskStars) diskStars.geometry.setDrawRange(0, diskStars.geometry.attributes.position.count / 2);
  for (const b of bodies) b.trail.visible = trailOn();
}
applyTier();

function updateBodies(dt) {
  for (const b of bodies) {
    const a = orbitAngle(b.p.periodYears, t, 20, b.phase);
    b.holder.position.set(Math.cos(a) * b.r, 0, -Math.sin(a) * b.r);
    b.mesh.rotation.y = spinAngle(b.p.dayHours, t);
    if (b.clouds) b.clouds.rotation.y = spinAngle(b.p.dayHours, t) * 1.15;
    if (!trailOn()) continue;
    const P = b.tpos, hp = b.holder.position;
    if (!b.filled) { for (let i = 0; i < TRAIL_N; i++) P.set([hp.x, hp.y, hp.z], i * 3); b.filled = true; }
    const dx = DRIFT.x * DRIFT_SPEED * dt, dy = DRIFT.y * DRIFT_SPEED * dt, dz = DRIFT.z * DRIFT_SPEED * dt;
    for (let i = 3; i < P.length; i += 3) { P[i] += dx; P[i + 1] += dy; P[i + 2] += dz; }
    b.acc += dt;
    if (b.acc >= b.step) { b.acc %= b.step; P.copyWithin(3, 0, P.length - 3); }
    P[0] = hp.x; P[1] = hp.y; P[2] = hp.z;
    b.trail.geometry.attributes.position.needsUpdate = true;
  }
}

function frame(dt) {
  t += dt;
  belt.rotation.y += dt * 0.01;
  if (sunMat.uniforms) sunMat.uniforms.t.value = t;
  sun.rotation.y += dt * 0.05;
  updateBodies(dt);

  const j = REDUCE ? { i: 1, f: 0, reading: false } : readJourney(), { i, f } = j;
  if (isJump(prevJ, j)) snapped = false;   // reload restore, anchor link, Home/End: cut, don't fly
  prevJ = j;
  const frames = keyframes(t), last = frames.length - 1;
  // the last leg goes from ~60 to ~2700 units: ease it exponentially so every bit of scroll pulls back by the same factor
  const k = i === last - 1 && f > 0 ? interpKeyframes(frames, i, (Math.exp(4 * f) - 1) / (Math.exp(4) - 1)) : interpKeyframes(frames, i, f);
  // reading: while a section's content is on screen, darken the scene 25% (not Hero or Contact)
  const reading = j.reading && i > 0 && i < SECTIONS.length - 1 ? 0.75 : 1;
  const ease = snapped ? 1 - Math.pow(0.94, dt * 60) : 1;
  tmpV.set(k.pos[0] + mouse.x * 2, k.pos[1] - mouse.y * 2, k.pos[2]);
  camPos.lerp(tmpV, ease); camLook.lerp(tmpV.set(...k.look), ease);
  if (!snapped) { camPos.set(k.pos[0], k.pos[1], k.pos[2]); camLook.set(...k.look); snapped = true; }
  cam.position.copy(camPos); cam.lookAt(camLook);
  const d = camPos.length();
  // a small star that twinkles, like the real stars around it
  glint.material.opacity = Math.min(1, Math.max(0, (d - 120) / 200)) * (0.8 + 0.2 * Math.sin(t * 2.3) * Math.sin(t * 3.7));
  glint.scale.setScalar(0.018 * (0.9 + 0.1 * Math.sin(t * 2.9)));
  // inside → outside: the sky band hands over to the disk as we pull away from the Sun
  const out = Math.min(1, Math.max(0, (d - 250) / 1400));
  skyRoot.position.copy(camPos);
  skyMat.opacity = skyMat.map ? 1 - out : 0;
  sky.visible = skyMat.opacity > 0.01;
  if (!REDUCE) updateWarp(dt);
  warpUniforms.uOpacity.value = 1 - 0.85 * out;
  if (stars.visible) {
    const u = starMat.uniforms;
    u.uTime.value = t; u.uPR.value = renderer.getPixelRatio(); u.uOpacity.value = 1 - 0.6 * out;
    u.uShift.value.x += (mouse.x * 0.035 - u.uShift.value.x) * 0.06; u.uShift.value.y += (-mouse.y * 0.035 - u.uShift.value.y) * 0.06;
  }
  disk.visible = !!diskMat.map && out > 0.01; diskMat.opacity = 0.72 * out;
  if (diskStars) { const o = Math.min(1, Math.max(0, (d - 120) / 900)); diskStars.visible = o > 0.01; diskStars.material.opacity = 0.85 * o; }
  dim += (k.dim * reading - dim) * (1 - Math.pow(0.95, dt * 60));
  canvas.style.opacity = dim.toFixed(3);

  renderer.clear();
  renderer.render(skyScene, cam);
  renderer.clearDepth();
  renderer.render(scene, cam);
  if (tipPt) starTip();
}

function loop(now) {
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(raw, 0.1);
  frame(dt);
  // auto-downgrade: mean frame time over ~2 s windows, after 2 s warm-up
  if (t > 2 && tier < 3) {
    sampleT += raw; sampleN++; sampleSum += raw * 1000;
    if (sampleT >= 2) { const nt = nextTier(tier, sampleSum / sampleN);
      if (nt !== tier) { tier = nt; applyTier(); } sampleT = sampleN = sampleSum = 0; }
  }
  raf = requestAnimationFrame(loop);
}

requestAnimationFrame(() => { idle(drainTextures); loadSky(); loadStars().catch(() => {}); });
{
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); sampleT = sampleN = sampleSum = 0; raf = requestAnimationFrame(loop); }
  });
  raf = requestAnimationFrame(loop);
}
document.documentElement.classList.add('space-on');


