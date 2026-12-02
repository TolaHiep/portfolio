// Run: node tests/space-math.test.mjs
import assert from 'node:assert/strict';
import { PLANETS, displayRadius, orbitAngle, spinAngle, smoothstep, interpKeyframes, nextTier, scrollPosition, stationAt }
  from '../assets/space-math.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} !≈ ${b}`);
const TAU = Math.PI * 2;

// display squeeze keeps order but compresses the range
assert.equal(displayRadius(1), 6);
assert.ok(displayRadius(30.07) > displayRadius(5.2));
assert.ok(displayRadius(30.07) / displayRadius(0.387) < 10);

// one Earth year = YEAR_SECONDS (20 s) = one full turn
near(orbitAngle(1, 20), TAU);
near(orbitAngle(0.2408, 20), TAU / 0.2408);
near(orbitAngle(1, 0, 20, 1.5), 1.5);

// spin: retrograde keeps its sign, fast spinners are clamped to 0.6 rev/s
assert.ok(spinAngle(-5832.5, 1) < 0);
assert.ok(Math.abs(spinAngle(9.9, 1)) <= TAU * 0.6 + 1e-9);
assert.ok(Math.abs(spinAngle(-5832.5, 1)) >= TAU * 0.05 - 1e-9);

assert.equal(smoothstep(-1), 0);
assert.equal(smoothstep(0.5), 0.5);
assert.equal(smoothstep(2), 1);

const F = [
  { pos: [0, 0, 0], look: [0, 0, -1], dim: 1 },
  { pos: [10, 20, 30], look: [1, 1, 1], dim: 0.5 },
  { pos: [5, 5, 5], look: [0, 0, 0], dim: 0.3 },
];
assert.deepEqual(interpKeyframes(F, 0, 0), F[0]);
assert.deepEqual(interpKeyframes(F, 0, 1), F[1]);
assert.deepEqual(interpKeyframes(F, 99, 0.3), F[2]);
assert.deepEqual(interpKeyframes(F, 0, 0.5).pos, [5, 10, 15]);

assert.equal(nextTier(0, 30), 1);
assert.equal(nextTier(3, 30), 3);
assert.equal(nextTier(1, 10), 1);

assert.equal(PLANETS.length, 8);
assert.ok(PLANETS.find(p => p.name === 'Saturn').ring);
near(PLANETS.find(p => p.name === 'Uranus').tiltDeg, 97.8, 0.05);

// scroll position: section i spans [top_i, top_i+h_i); y = viewport centre in page px
const tops = [0, 800, 1600], hs = [800, 800, 400];
assert.equal(scrollPosition(tops, hs, 0), 0);
assert.equal(scrollPosition(tops, hs, 400), 0.5);
assert.equal(scrollPosition(tops, hs, 1200), 1.5);
assert.equal(scrollPosition(tops, hs, -50), 0);          // above first section
assert.equal(scrollPosition(tops, hs, 5000), 2.999);      // below last section clamps
// gap between sections (margins) counts as the end of the previous one
assert.equal(scrollPosition([0, 900], [800, 800], 850), 0.999);

// camera holds keyframe i around the middle of section i
assert.deepEqual(stationAt(0.2), { i: 0, f: 0 });
assert.deepEqual(stationAt(1.5), { i: 1, f: 0 });
assert.deepEqual(stationAt(2.0), { i: 1, f: 0.5 });
assert.deepEqual(stationAt(5.9, 6), { i: 5, f: 0 });

console.log('ok');
