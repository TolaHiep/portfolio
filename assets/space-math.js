/* Pure math for the space scene. No DOM, no Three.js: checked by
   `node tests/space-math.test.mjs`.

   What is real and what is squeezed:
   - real: orbital period ratios, axial tilts, sidereal day sign (retrograde)
   - squeezed: distances (r^0.42, as Mẫu 1 does), planet sizes (not to scale),
     spin speed (clamped to a visible range; true ratios span 1:600) */

const TAU = Math.PI * 2;

// a = semi-major axis (AU), period (Earth years), tilt (deg), day = sidereal rotation (h; <0 retrograde)
export const PLANETS = [
  { name: 'Mercury', aAU: 0.387, periodYears: 0.2408, tiltDeg: 0.03,  dayHours: 1407.6,  radius: 0.38, kind: 'rock',  colors: ['#8c8580', '#b5aea6', '#5e5852'] },
  { name: 'Venus',   aAU: 0.723, periodYears: 0.6152, tiltDeg: 177.4, dayHours: -5832.5, radius: 0.62, kind: 'rock',  colors: ['#d9b77a', '#f1d9a6', '#b38a4e'] },
  { name: 'Earth',   aAU: 1.0,   periodYears: 1.0,    tiltDeg: 23.44, dayHours: 23.93,   radius: 0.66, kind: 'earth', colors: ['#1d4e89', '#3f8f4a', '#ffffff'] },
  { name: 'Mars',    aAU: 1.524, periodYears: 1.8809, tiltDeg: 25.19, dayHours: 24.62,   radius: 0.48, kind: 'rock',  colors: ['#b4492a', '#d9774b', '#7a2e1a'] },
  { name: 'Jupiter', aAU: 5.203, periodYears: 11.862, tiltDeg: 3.13,  dayHours: 9.93,    radius: 1.55, kind: 'gas',   colors: ['#c9a27a', '#efe0c8', '#9c6b45', '#d8b48e'] },
  { name: 'Saturn',  aAU: 9.537, periodYears: 29.457, tiltDeg: 26.73, dayHours: 10.66,   radius: 1.3,  kind: 'gas',   colors: ['#d8c08f', '#efe2bf', '#b89a63'], ring: true },
  { name: 'Uranus',  aAU: 19.19, periodYears: 84.011, tiltDeg: 97.77, dayHours: -17.24,  radius: 0.95, kind: 'ice',   colors: ['#9fd8de', '#c6eef0', '#7cc0c9'] },
  { name: 'Neptune', aAU: 30.07, periodYears: 164.79, tiltDeg: 28.32, dayHours: 16.11,   radius: 0.92, kind: 'ice',   colors: ['#3d64d8', '#6d8ff0', '#2a47a8'] },
];

export const displayRadius = (aAU, k = 6, p = 0.42) => k * aAU ** p;

export const orbitAngle = (periodYears, tSec, yearSeconds = 20, phase = 0) =>
  phase + TAU * tSec / (periodYears * yearSeconds);

// Earth spins 365 turns per orbit; mapped so Earth ≈ 0.3 rev/s, then clamped.
export function spinAngle(dayHours, tSec, yearSeconds = 20) {
  const raw = 0.3 * (23.93 / Math.abs(dayHours)) * (20 / yearSeconds);
  const revPerSec = Math.min(0.6, Math.max(0.05, raw));
  return Math.sign(dayHours) * TAU * revPerSec * tSec;
}

export const smoothstep = x => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function interpKeyframes(frames, i, f) {
  const last = frames.length - 1;
  if (i >= last) return frames[last];
  const a = frames[Math.max(0, i)], b = frames[Math.max(0, i) + 1], t = smoothstep(f);
  if (t === 0) return a;
  if (t === 1) return b;
  return { pos: lerp3(a.pos, b.pos, t), look: lerp3(a.look, b.look, t), dim: lerp(a.dim, b.dim, t) };
}

export const nextTier = (tier, meanMs) => (meanMs > 22 ? Math.min(tier + 1, 3) : tier);
