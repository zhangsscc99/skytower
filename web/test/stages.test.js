import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSkyStage,
  getPurpleBlend,
  getDeepBlueBlend,
  getSwayParams,
} from '../src/stages.js';

test('sky stage thresholds are exact at <50, 50..59, and >=60', () => {
  for (const f of [0, 1, 25, 49]) {
    const s = getSkyStage(f);
    assert.equal(s.stage, 'night');
    assert.equal(s.stageId, 0);
    assert.equal(s.hasGeese, false);
    assert.equal(s.hasSmallPlane, false);
    assert.equal(s.hasJumboJet, false);
    assert.equal(s.hasStars, false);
    assert.equal(s.purpleBlend, 0);
  }

  for (const f of [50, 54, 59]) {
    const s = getSkyStage(f);
    assert.equal(s.stage, 'deep_blue');
    assert.equal(s.stageId, 1);
    assert.equal(s.hasGeese, true);
    assert.equal(s.hasSmallPlane, true);
    assert.equal(s.hasJumboJet, false);
    assert.equal(s.hasStars, false);
    assert.equal(s.deepBlueBlend, 1);
    assert.equal(s.purpleBlend, 0);
    // Deep blue palette: blue channel dominates strongly
    assert.ok(s.palette.mid[2] > s.palette.mid[0] * 3);
  }

  for (const f of [60, 62, 65, 80, 120]) {
    const s = getSkyStage(f);
    assert.equal(s.stage, 'dark_purple');
    assert.equal(s.stageId, 2);
    assert.equal(s.hasJumboJet, true);
    assert.equal(s.hasStars, true);
    assert.ok(s.starDensity >= 0.45);
    assert.ok(s.purpleBlend > 0.3);
  }
});

test('deep-blue -> dark-purple transition is smooth and continuous (not a hard cut)', () => {
  assert.equal(getDeepBlueBlend(49), 0);
  assert.ok(getDeepBlueBlend(49.5) > 0 && getDeepBlueBlend(49.5) < 1);
  assert.equal(getDeepBlueBlend(50), 1);

  assert.equal(getPurpleBlend(59), 0);
  assert.equal(getPurpleBlend(64), 1);

  let prevBlend = getPurpleBlend(59);
  let prevMid = getSkyStage(59).palette.mid;

  for (let f = 59.25; f <= 65.0; f += 0.25) {
    const b = getPurpleBlend(f);
    const mid = getSkyStage(f).palette.mid;

    assert.ok(b >= prevBlend, `purpleBlend must be monotonic at floor ${f}`);
    // Bounded step size verifies continuity (no hard 0->1 jump)
    assert.ok(b - prevBlend < 0.25, `purpleBlend jumped too abruptly at floor ${f}: ${b - prevBlend}`);

    const maxChannelDelta = Math.max(
      Math.abs(mid[0] - prevMid[0]),
      Math.abs(mid[1] - prevMid[1]),
      Math.abs(mid[2] - prevMid[2])
    );
    assert.ok(maxChannelDelta <= 10, `sky RGB jumped too abruptly at floor ${f}: delta=${maxChannelDelta}`);

    prevBlend = b;
    prevMid = mid;
  }

  // Floor 60 must be visibly distinct from floor 59, and floor 65 deeper purple than floor 60
  const b59 = getPurpleBlend(59);
  const b60 = getPurpleBlend(60);
  const b65 = getPurpleBlend(65);
  assert.ok(b59 < b60 && b60 < b65);
});

test('platform sway surges sharply at floor 60 and rises monotonically 60->70 with upper bound', () => {
  const s59 = getSwayParams(59);
  const s60 = getSwayParams(60);
  const s70 = getSwayParams(70);
  const s500 = getSwayParams(500);

  // Significant difficulty surge right at floor 60
  assert.ok(s60.ampX >= s59.ampX * 1.75, `expected sharp sway jump at 60: 59=${s59.ampX}, 60=${s60.ampX}`);
  assert.ok(s60.tiltAmp >= s59.tiltAmp * 1.9, `expected sharp tilt jump at 60: 59=${s59.tiltAmp}, 60=${s60.tiltAmp}`);

  // Strictly monotonic from 60 -> 70
  for (let f = 60; f < 70; f++) {
    const cur = getSwayParams(f);
    const next = getSwayParams(f + 1);
    assert.ok(next.ampX > cur.ampX, `ampX must increase ${f}->${f + 1}`);
    assert.ok(next.tiltAmp > cur.tiltAmp, `tiltAmp must increase ${f}->${f + 1}`);
    assert.ok(next.freq > cur.freq, `freq must increase ${f}->${f + 1}`);
  }

  // Bounded above so high floors never become unplayable
  assert.ok(s70.ampX <= s70.maxAmpX);
  assert.ok(s500.ampX <= s500.maxAmpX);
  assert.ok(s500.tiltAmp <= s500.maxTiltAmp);
});
