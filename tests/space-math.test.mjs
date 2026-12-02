// Run: node tests/space-math.test.mjs
import assert from 'node:assert/strict';
import { PLANETS, displayRadius, orbitAngle, spinAngle, smoothstep, interpKeyframes, nextTier, journeyAt, isJump }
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

// journey: content spans per section; the camera holds station i over section i's content
// and flies i -> i+1 across the open sky between them
const spans = [{ start: 0, end: 900 }, { start: 1300, end: 2000 }, { start: 2400, end: 3000 }];
assert.deepEqual(journeyAt(spans, -10), { i: 0, f: 0, reading: false });
assert.deepEqual(journeyAt(spans, 450), { i: 0, f: 0, reading: true });
assert.deepEqual(journeyAt(spans, 1100), { i: 0, f: 0.5, reading: false });  // mid-gap
assert.deepEqual(journeyAt(spans, 1300), { i: 1, f: 0, reading: true });     // arrived as content starts
assert.deepEqual(journeyAt(spans, 2200), { i: 1, f: 0.5, reading: false });
assert.deepEqual(journeyAt(spans, 9999), { i: 2, f: 0, reading: false });    // past the end holds last

// a jump (reload restore, anchor, Home/End) snaps instead of flying
assert.equal(isJump({ i: 0, f: 0 }, { i: 3, f: 0 }), true);
assert.equal(isJump({ i: 1, f: 0.2 }, { i: 1, f: 0.6 }), false);
assert.equal(isJump({ i: 1, f: 0.9 }, { i: 2, f: 0 }), false);

console.log('ok');
