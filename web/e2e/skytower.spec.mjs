import { test, expect } from '@playwright/test';

function attachErrorCollector(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

/**
 * Sample average RGB color in a sky strip of the rendered canvas (excluding HUD borders).
 */
async function sampleSkyRgb(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    // Sample left-center sky band below top HUD and away from right buttons
    const x0 = Math.floor(w * 0.12);
    const y0 = Math.floor(h * 0.22);
    const sw = Math.floor(w * 0.28);
    const sh = Math.floor(h * 0.08);
    const data = ctx.getImageData(x0, y0, sw, sh).data;

    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    let nonEmpty = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      if (data[i] + data[i + 1] + data[i + 2] > 0) nonEmpty += 1;
      count += 1;
    }
    return {
      r: Math.round(r / count),
      g: Math.round(g / count),
      b: Math.round(b / count),
      nonEmptyRatio: nonEmpty / count,
      clientW: canvas.clientWidth,
      clientH: canvas.clientHeight,
    };
  });
}

test('real input climbs to >=10 floors on 390x844 viewport with localStorage persistence and zero console errors', async ({ page }) => {
  const errors = attachErrorCollector(page);
  await page.goto('/?seed=20261215');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));

  const initMetrics = await sampleSkyRgb(page);
  expect(initMetrics.clientW).toBe(390);
  expect(initMetrics.clientH).toBe(844);
  expect(initMetrics.nonEmptyRatio).toBeGreaterThan(0.95);

  const box = await page.locator('#game-canvas').boundingBox();
  expect(box).not.toBeNull();

  // Climb using real mouse clicks aimed at each upcoming yellow building block
  const deadline = Date.now() + 24_000;
  let state = await page.evaluate(() => window.__SKYTOWER__.getState());

  while (state.floor < 10 && Date.now() < deadline) {
    if (state.mode === 'gameover') {
      // Retry cleanly if a mis-timed click ever occurs
      await page.keyboard.press('Space');
      await page.waitForTimeout(60);
    } else if (state.player.grounded && state.nextPlatform) {
      const targetX = Math.max(24, Math.min(366, state.nextPlatform.screenX));
      const targetY = Math.max(120, Math.min(700, state.nextPlatform.screenY));
      await page.mouse.click(box.x + targetX, box.y + targetY);
      await page.waitForTimeout(160);
    } else {
      await page.waitForTimeout(55);
    }
    state = await page.evaluate(() => window.__SKYTOWER__.getState());
  }

  expect(state.floor).toBeGreaterThanOrEqual(10);
  expect(state.score).toBeGreaterThan(0);

  const persistedBest = await page.evaluate(() => Number(window.localStorage.getItem('skytower_best_floor') || '0'));
  expect(persistedBest).toBeGreaterThanOrEqual(10);
  expect(errors).toEqual([]);
});

test('?floor=49, ?floor=59, ?floor=60 render distinct sky stages, entities, and floor-60 sway surge', async ({ page }) => {
  const errors = attachErrorCollector(page);

  // Stage 0: Floor 49 (Night Sky)
  await page.goto('/?floor=49&seed=101');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));
  await page.waitForTimeout(120);
  const s49 = await page.evaluate(() => window.__SKYTOWER__.getState());
  const rgb49 = await sampleSkyRgb(page);

  expect(s49.floor).toBe(49);
  expect(s49.stage).toBe('night');
  expect(s49.hasGeese).toBe(false);
  expect(s49.hasSmallPlane).toBe(false);
  expect(s49.hasJumboJet).toBe(false);
  expect(s49.visibleStars).toBe(0);

  // Stage 1: Floor 59 (Deep Blue + Clouds + Geese + Small Plane)
  await page.goto('/?floor=59&seed=101');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));
  await page.waitForTimeout(120);
  const s59 = await page.evaluate(() => window.__SKYTOWER__.getState());
  const rgb59 = await sampleSkyRgb(page);

  expect(s59.floor).toBe(59);
  expect(s59.stage).toBe('deep_blue');
  expect(s59.hasGeese).toBe(true);
  expect(s59.hasSmallPlane).toBe(true);
  expect(s59.hasJumboJet).toBe(false);
  expect(s59.visibleStars).toBe(0);
  // Visually deeper royal blue than floor 49
  expect(rgb59.b).toBeGreaterThan(rgb49.b + 15);
  expect(rgb59.b).toBeGreaterThan(rgb59.r * 2.5);

  // Stage 2: Floor 60 (Dark Purple Gradient + Stars + Jumbo Boeing + Sway Surge + "60层" Banner)
  await page.goto('/?floor=60&seed=101');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));
  await page.waitForTimeout(120);
  const s60a = await page.evaluate(() => window.__SKYTOWER__.getState());
  const rgb60 = await sampleSkyRgb(page);

  expect(s60a.floor).toBe(60);
  expect(s60a.stage).toBe('dark_purple');
  expect(s60a.hasJumboJet).toBe(true);
  expect(s60a.visibleStars).toBeGreaterThan(10);
  expect(s60a.purpleBlend).toBeGreaterThan(0.3);
  expect(s60a.bannerText).toBe('60层');
  expect(s60a.swayAmp).toBeGreaterThan(s59.swayAmp * 1.75);
  // Visually purple-shifted compared to floor 59 (higher red relative to green)
  expect(rgb60.r).toBeGreaterThan(rgb59.r);

  // Verify visible motion: platform actually sways across 350ms
  await page.waitForTimeout(350);
  const s60b = await page.evaluate(() => window.__SKYTOWER__.getState());
  expect(Math.abs(s60b.nextPlatform.x - s60a.nextPlatform.x)).toBeGreaterThan(3);

  expect(errors).toEqual([]);
});

test('death to restart completes in <300ms with zero confirmation dialog', async ({ page }) => {
  const errors = attachErrorCollector(page);
  let dialogCount = 0;
  page.on('dialog', async (d) => {
    dialogCount += 1;
    await d.dismiss();
  });

  // Start at floor 5 so falling off immediately drops below camera
  await page.goto('/?floor=5&seed=555');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));

  const box = await page.locator('#game-canvas').boundingBox();
  // Jump far toward the opposite corner from the platform to fall into the abyss
  const st0 = await page.evaluate(() => window.__SKYTOWER__.getState());
  const farX = st0.player.x > 195 ? 18 : 372;
  await page.mouse.click(box.x + farX, box.y + 520);

  // Hold movement toward edge so player misses lower platforms cleanly
  const edgeKey = farX < 195 ? 'ArrowLeft' : 'ArrowRight';
  await page.keyboard.down(edgeKey);
  await page.waitForFunction(() => window.__SKYTOWER__.getState().mode === 'gameover', { timeout: 8000 });
  await page.keyboard.up(edgeKey);

  // Measure death -> restart latency via retry button click
  const retryRect = await page.evaluate(() => window.__SKYTOWER__.getHudRects().btnRetry);
  const t0 = Date.now();
  await page.mouse.click(box.x + retryRect.x + retryRect.w / 2, box.y + retryRect.y + retryRect.h / 2);
  await page.waitForFunction(() => {
    const s = window.__SKYTOWER__.getState();
    return s.mode === 'playing' && s.floor === 0;
  }, { timeout: 1000 });
  const restartMs = Date.now() - t0;

  console.log(`[metric] death_to_restart_ms=${restartMs}`);
  expect(restartMs).toBeLessThan(300);
  expect(dialogCount).toBe(0);
  expect(errors).toEqual([]);
});

test('top-right pixel HUD buttons toggle music, sfx, and pause menu cleanly', async ({ page }) => {
  const errors = attachErrorCollector(page);
  await page.goto('/?floor=10&seed=303');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));

  const box = await page.locator('#game-canvas').boundingBox();
  const rects = await page.evaluate(() => window.__SKYTOWER__.getHudRects());

  const before = await page.evaluate(() => window.__SKYTOWER__.getState());
  await page.mouse.click(box.x + rects.btnMusic.x + rects.btnMusic.w / 2, box.y + rects.btnMusic.y + rects.btnMusic.h / 2);
  await page.mouse.click(box.x + rects.btnSfx.x + rects.btnSfx.w / 2, box.y + rects.btnSfx.y + rects.btnSfx.h / 2);
  await page.mouse.click(box.x + rects.btnMenu.x + rects.btnMenu.w / 2, box.y + rects.btnMenu.y + rects.btnMenu.h / 2);

  const paused = await page.evaluate(() => window.__SKYTOWER__.getState());
  expect(paused.musicEnabled).toBe(!before.musicEnabled);
  expect(paused.sfxEnabled).toBe(!before.sfxEnabled);
  expect(paused.mode).toBe('paused');

  // Resume from menu
  await page.mouse.click(box.x + rects.btnResume.x + rects.btnResume.w / 2, box.y + rects.btnResume.y + rects.btnResume.h / 2);
  const resumed = await page.evaluate(() => window.__SKYTOWER__.getState());
  expect(resumed.mode).toBe('playing');
  expect(errors).toEqual([]);
});

test('5-second main thread TaskDuration <= 3.0s at heavy floor-60 scene', async ({ page, context }) => {
  const errors = attachErrorCollector(page);
  await page.goto('/?floor=60&seed=6060');
  await page.waitForFunction(() => Boolean(window.__SKYTOWER__));

  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');

  const getTaskDuration = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const found = metrics.find((m) => m.name === 'TaskDuration');
    return found ? found.value : 0;
  };

  const tStart = await getTaskDuration();
  await page.waitForTimeout(5000);
  const tEnd = await getTaskDuration();
  const deltaSec = Number((tEnd - tStart).toFixed(4));

  console.log(`[metric] task_duration_5s_sec=${deltaSec}`);
  expect(deltaSec).toBeLessThanOrEqual(3.0);
  expect(errors).toEqual([]);
});

test('milestone ink stays on the right and the compact menu can launch a boost', async ({ page }) => {
  const errors = attachErrorCollector(page);
  for (const floor of [50, 60]) {
    await page.goto('/?floor=' + floor);
    const ink = await page.evaluate(() => {
      const ctx = document.querySelector('canvas').getContext('2d');
      const { data } = ctx.getImageData(245, 490, 140, 75);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 240 && data[i+1] > 205 && data[i+2] < 20) count++;
      }
      return count;
    });
    expect(ink).toBeGreaterThan(1200);
  }
  const controls = await page.evaluate(() => window.__SKYTOWER__.getHudRects());
  for (const r of [controls.btnMenu, controls.btnMenuBoost]) {
    await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  }
  await page.waitForFunction(() => window.__SKYTOWER__.getState().floor === 63);
  expect(errors).toEqual([]);
});
