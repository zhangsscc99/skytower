import test from 'node:test';
import assert from 'node:assert/strict';
import { WORLD_W, PHYSICS, PLAYER_W } from '../src/config.js';
import {
  generateTower,
  checkPlatformReachability,
  updatePlatformMotion,
  getPlatformSurfaceY,
  testPlatformLanding,
} from '../src/generator.js';

test('generator: every platform is reachable across 25 random seeds and 120 floors', () => {
  const seeds = [1, 7, 42, 99, 123, 512, 1337, 2026, 4096, 8191, 12345, 31415, 65535,
    77777, 88888, 99999, 135791, 246802, 555123, 987654, 104729, 20261215, 333333, 444444, 777111];

  for (const seed of seeds) {
    const { platforms } = generateTower(120, seed);
    assert.equal(platforms.length, 121);
    for (let i = 0; i < 120; i++) {
      const prev = platforms[i];
      const next = platforms[i + 1];
      const res = checkPlatformReachability(prev, next, PHYSICS);
      assert.equal(
        res.reachable,
        true,
        `Seed ${seed} floor ${i}->${i + 1} unreachable: ${JSON.stringify(res)}`
      );
      assert.equal(res.inBounds, true, `Seed ${seed} floor ${i + 1} out of screen bounds`);
    }
  }
});

test('platform sway & tilt motion stays within declared bounds and screen width', () => {
  const { platforms } = generateTower(85, 2026);
  const sampleFloors = [0, 3, 25, 55, 60, 75, 85];

  for (const f of sampleFloors) {
    const plat = platforms[f];
    let minX = Infinity;
    let maxX = -Infinity;
    let maxAbsTilt = 0;

    for (let step = 0; step < 200; step++) {
      const t = step * 0.05;
      updatePlatformMotion(plat, t);
      minX = Math.min(minX, plat.x);
      maxX = Math.max(maxX, plat.x);
      maxAbsTilt = Math.max(maxAbsTilt, Math.abs(plat.tilt));

      // Must never exceed horizontal sway amplitude or screen borders
      assert.ok(Math.abs(plat.x - plat.baseX) <= plat.swayAmp + 1e-6);
      assert.ok(Math.abs(plat.tilt) <= plat.tiltAmp + 1e-6);
      assert.ok(plat.x - plat.w / 2 >= 0, `floor ${f} left edge clipped: ${plat.x - plat.w / 2}`);
      assert.ok(plat.x + plat.w / 2 <= WORLD_W, `floor ${f} right edge clipped: ${plat.x + plat.w / 2}`);
    }

    if (f >= 60) {
      assert.ok(maxX - minX > 80, `floor ${f} should visibly sway >80px peak-to-peak, got ${maxX - minX}`);
      assert.ok(maxAbsTilt > 0.15, `floor ${f} should visibly tilt, got ${maxAbsTilt}`);
    }
  }
});

test('tilted platform surface height and collision detection stay within landing band', () => {
  const plat = {
    floor: 65,
    baseX: 195,
    x: 195,
    prevX: 195,
    y: -500,
    w: 72,
    h: 54,
    swayAmp: 60,
    tiltAmp: 0.22,
    freq: 2.2,
    phase: 0,
    tilt: 0.2, // tilted down to the right
  };

  const centerSurface = getPlatformSurfaceY(plat, 195);
  const rightSurface = getPlatformSurfaceY(plat, 225);
  const leftSurface = getPlatformSurfaceY(plat, 165);

  assert.equal(centerSurface, -500);
  assert.ok(rightSurface > centerSurface, 'right edge should be lower for positive tilt');
  assert.ok(leftSurface < centerSurface, 'left edge should be higher for positive tilt');

  // Descending onto right side of tilted platform -> hit
  const hitRight = testPlatformLanding(plat, 225, rightSurface - 6, rightSurface + 4, 240, PLAYER_W);
  assert.equal(hitRight.hit, true);
  assert.ok(Math.abs(hitRight.surfaceY - rightSurface) < 1e-6);
  assert.equal(hitRight.isPerfect, false);

  // Descending onto center -> hit + perfect
  const hitCenter = testPlatformLanding(plat, 197, centerSurface - 5, centerSurface + 3, 210, PLAYER_W);
  assert.equal(hitCenter.hit, true);
  assert.equal(hitCenter.isPerfect, true);

  // Ascending through platform from below -> no hit
  const ascending = testPlatformLanding(plat, 195, centerSurface + 10, centerSurface - 10, -400, PLAYER_W);
  assert.equal(ascending.hit, false);

  // Outside horizontal landing band -> no hit
  const outside = testPlatformLanding(plat, 195 + plat.w, centerSurface - 4, centerSurface + 4, 200, PLAYER_W);
  assert.equal(outside.hit, false);
});
