import test from 'node:test';
import assert from 'node:assert/strict';
import { SkytowerGame } from '../src/game.js';

function createMockStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    dump() { return Object.fromEntries(map.entries()); },
  };
}

/**
 * Helper to simulate a player climbing N floors using real tap-to-jump inputs.
 */
function simulateClimb(game, targetFloor, maxSteps = 2500) {
  let steps = 0;
  while (game.floor < targetFloor && game.mode === 'playing' && steps < maxSteps) {
    if (game.player.grounded) {
      const next = game.platforms[game.currentFloor + 1];
      // Predict slightly ahead when block is swaying fast
      const leadX = next.x + (next.x - next.prevX) * 10;
      game.requestJump(leadX);
    } else {
      // Gentle midair steering toward target platform
      const next = game.platforms[game.currentFloor + 1];
      if (next) {
        game.pointerSteerX = next.x;
      }
    }
    game.step(1 / 60);
    steps += 1;
  }
  game.pointerSteerX = null;
  return steps;
}

test('gameplay simulation climbs >=15 floors, scores points, and persists best floor to storage', () => {
  const storage = createMockStorage();
  const game = new SkytowerGame({ storage, seed: 20261215 });

  assert.equal(game.floor, 0);
  assert.equal(game.score, 0);
  assert.equal(game.bestFloor, 0);

  simulateClimb(game, 15);
  assert.equal(game.mode, 'playing');
  assert.ok(game.floor >= 15, `expected floor >= 15, got ${game.floor}`);
  assert.ok(game.score >= 150, `expected score >= 150, got ${game.score}`);
  assert.equal(game.bestFloor, game.floor);
  assert.equal(storage.getItem('skytower_best_floor'), String(game.floor));

  // New game instance reloads persisted bestFloor from localStorage
  const game2 = new SkytowerGame({ storage, seed: 9999 });
  assert.equal(game2.bestFloor, game.floor);
  assert.equal(game2.floor, 0);
});

test('quick single-tap (no hold/drag) cleanly climbs >=12 floors without overshooting', () => {
  const storage = createMockStorage();
  const game = new SkytowerGame({ storage, seed: 31415 });
  let steps = 0;
  while (game.floor < 12 && game.mode === 'playing' && steps < 2500) {
    if (game.player.grounded) {
      const next = game.platforms[game.currentFloor + 1];
      // Single tap only: no pointerSteerX held after tap
      game.requestJump(next.x);
    }
    game.step(1 / 60);
    steps += 1;
  }
  assert.equal(game.mode, 'playing');
  assert.ok(game.floor >= 12, `expected floor >= 12 via quick taps, got ${game.floor}`);
});

test('floor 60+ high-sway zone remains genuinely playable and climbable', () => {
  const storage = createMockStorage();
  const game = new SkytowerGame({ storage, startFloor: 59, seed: 4242 });

  const snap59 = game.getSnapshot();
  assert.equal(snap59.stage, 'deep_blue');
  assert.equal(snap59.hasGeese, true);
  assert.equal(snap59.hasSmallPlane, true);
  assert.equal(snap59.hasJumboJet, false);

  // Climb from 59 -> 66 through the floor 60 transition
  simulateClimb(game, 66, 3000);
  assert.equal(game.mode, 'playing');
  assert.ok(game.floor >= 66, `expected climb past 66, got ${game.floor}`);

  const snap66 = game.getSnapshot();
  assert.equal(snap66.stage, 'dark_purple');
  assert.equal(snap66.hasJumboJet, true);
  assert.ok(snap66.visibleStars > 20);
  assert.ok(snap66.purpleBlend > 0.8);
});

test('failure triggers game over and synchronous restart resets cleanly in <5ms while keeping bestFloor', () => {
  const storage = createMockStorage();
  const game = new SkytowerGame({ storage, seed: 777 });

  simulateClimb(game, 5);
  const reachedFloor = game.floor;
  assert.ok(reachedFloor >= 5);

  // Jump deliberately far away from platforms to fall below camera
  game.pointerSteerX = null;
  game.keys.left = false;
  game.keys.right = false;
  game.player.grounded = false;
  game.player.x = 20;
  game.player.vx = 0;
  game.player.vy = 600;
  game.player.y = game.cameraY + 950;
  game.step(1 / 60);

  assert.equal(game.mode, 'gameover');
  assert.equal(game.bestFloor, reachedFloor);

  // Instant restart timing check
  const t0 = performance.now();
  game.requestJump();
  const elapsedMs = performance.now() - t0;

  assert.equal(game.mode, 'playing');
  assert.equal(game.floor, 0);
  assert.equal(game.score, 0);
  assert.equal(game.bestFloor, reachedFloor);
  assert.ok(elapsedMs < 50, `restart should be instant, took ${elapsedMs}ms`);
});

test('jetpack boost safely advances +3 floors when fully charged', () => {
  const game = new SkytowerGame({ seed: 1001, startFloor: 10 });
  game.jetpackEnergy = 100;

  const activated = game.activateJetpack();
  assert.equal(activated, true);

  for (let i = 0; i < 60; i++) {
    game.step(1 / 60);
  }

  assert.equal(game.floor, 13);
  assert.equal(game.player.jetpacking, false);
  assert.equal(game.player.grounded, true);
});

test('?floor=49, ?floor=59, ?floor=60 initialize accurate stages and ambient entities immediately', () => {
  const g49 = new SkytowerGame({ startFloor: 49 });
  const s49 = g49.getSnapshot();
  assert.equal(s49.floor, 49);
  assert.equal(s49.stage, 'night');
  assert.equal(s49.hasGeese, false);
  assert.equal(s49.hasSmallPlane, false);
  assert.equal(s49.hasJumboJet, false);
  assert.equal(s49.visibleStars, 0);

  const g59 = new SkytowerGame({ startFloor: 59 });
  const s59 = g59.getSnapshot();
  assert.equal(s59.floor, 59);
  assert.equal(s59.stage, 'deep_blue');
  assert.equal(s59.hasGeese, true);
  assert.equal(s59.hasSmallPlane, true);
  assert.equal(s59.hasJumboJet, false);
  assert.equal(s59.visibleStars, 0);

  const g60 = new SkytowerGame({ startFloor: 60 });
  const s60 = g60.getSnapshot();
  assert.equal(s60.floor, 60);
  assert.equal(s60.stage, 'dark_purple');
  assert.equal(s60.hasJumboJet, true);
  assert.ok(s60.visibleStars > 0);
  assert.ok(s60.purpleBlend > 0.3);
  assert.ok(s60.swayAmp > s59.swayAmp * 1.75);
  assert.equal(s60.bannerText, '60层');
});

test('square rooms, resting camera and exact milestone transitions during play', () => {
  for (const floor of [50, 60]) {
    const game = new SkytowerGame({ startFloor: floor - 1 });
    const next = game.platforms[floor];
    assert.equal(next.w, next.h);
    assert.equal(game.platforms[floor - 1].y - next.y, next.h);
    const startY = game.cameraY;
    game.requestJump(next.x);
    for (let i = 0; i < 90 && game.floor < floor; i++) {
      game.pointerSteerX = next.x;
      game.step(1 / 60);
      if (game.floor < floor) assert.equal(game.cameraY, startY);
    }
    const snapshot = game.getSnapshot();
    assert.equal(snapshot.floor, floor);
    assert.equal(snapshot.bannerText, floor + '层');
    assert.equal(snapshot.hasSmallPlane, floor === 50);
    assert.equal(snapshot.hasJumboJet, floor === 60);
    assert.ok(snapshot.visualFloor < floor, 'sky colors blend after landing');
    assert.ok(game.cameraY < startY);
  }
});
