// 摩天楼跳跃（抖音小站版）Playwright 端到端实跑验收
// 视口：390x844（手机竖屏），workers: 1，支持 --repeat-each=3 稳定全绿
import { test, expect } from '@playwright/test';

async function inspectCanvasCoverage(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    let nonEmpty = 0;
    let total = 0;
    // 每 6 像素采样以保持毫秒级速度
    for (let y = 0; y < height; y += 6) {
      for (let x = 0; x < width; x += 6) {
        const idx = (y * width + x) * 4;
        const a = data[idx + 3];
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        total += 1;
        if (a > 0 && (r + g + b) > 12) nonEmpty += 1;
      }
    }
    // 同时采样顶部天空区域的平均 RGB，用于真实像素验证阶段色板
    let skyR = 0;
    let skyG = 0;
    let skyB = 0;
    let skyN = 0;
    for (let y = 6; y < Math.floor(height * 0.12); y += 4) {
      for (let x = Math.floor(width * 0.35); x < Math.floor(width * 0.65); x += 4) {
        const idx = (y * width + x) * 4;
        skyR += data[idx];
        skyG += data[idx + 1];
        skyB += data[idx + 2];
        skyN += 1;
      }
    }
    return {
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight,
      width,
      height,
      nonEmptyRatio: total > 0 ? nonEmpty / total : 0,
      skyAvgRgb: skyN > 0 ? [Math.round(skyR / skyN), Math.round(skyG / skyN), Math.round(skyB / skyN)] : [0, 0, 0],
    };
  });
}

test('Feed 首屏无参数渲染正常、物理中轴居中、热区>=88x88 且单击可进入详情页', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto('/');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.scene === 'feed');
  await page.waitForTimeout(250);

  const cov = await inspectCanvasCoverage(page);
  expect(cov).not.toBeNull();
  expect(cov.clientWidth).toBe(390);
  expect(cov.clientHeight).toBe(844);
  expect(cov.nonEmptyRatio).toBeGreaterThan(0.95);

  const feedState = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  expect(feedState.scene).toBe('feed');
  expect(feedState.ctaRect.width).toBeGreaterThanOrEqual(88);
  expect(feedState.ctaRect.height).toBeGreaterThanOrEqual(88);
  const ctaCenter = (feedState.ctaRect.left + feedState.ctaRect.right) / 2;
  expect(Math.abs(ctaCenter - 195)).toBeLessThanOrEqual(2);

  // 真实单击 Feed 中央大按钮进入详情页
  await page.mouse.click(ctaCenter, (feedState.ctaRect.top + feedState.ctaRect.bottom) / 2);
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.scene === 'detail');

  const detailState = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  expect(detailState.scene).toBe('detail');
  expect(detailState.floor).toBe(0);
  expect(errors).toEqual([]);
});

test('Detail 真实点击输入可攀爬到 >=10 层，且画面饱满、无 console error', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto('/?scene=detail&seed=20261215');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.scene === 'detail');
  await page.waitForTimeout(180);

  const cov = await inspectCanvasCoverage(page);
  expect(cov.clientWidth).toBe(390);
  expect(cov.clientHeight).toBe(844);
  expect(cov.nonEmptyRatio).toBeGreaterThan(0.95);

  // 使用真实鼠标/触摸点击下一块平台位置（单指点哪跳哪玩法）连续爬升至 >= 10 层
  let reachedFloor = 0;
  for (let attempt = 0; attempt < 30; attempt++) {
    const st = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
    reachedFloor = st.floor;
    if (reachedFloor >= 10) break;
    if (st.status === 'gameover') break;

    if (st.hero.onGround && st.nextPlatform) {
      const targetScreenX = st.worldOffsetX + st.nextPlatform.x * st.worldScale;
      const tapY = Math.max(120, Math.min(480, 320));
      await page.mouse.click(targetScreenX, tapY);
    }
    await page.waitForTimeout(260);
  }

  const finalState = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  expect(finalState.floor).toBeGreaterThanOrEqual(10);
  expect(finalState.score).toBeGreaterThanOrEqual(100);
  expect(errors).toEqual([]);
});

test('阶段验收：?floor=49 / 59 / 60 状态、天空色板像素与摇晃增幅准确触发', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  // 49 层：基础夜空
  await page.goto('/?scene=detail&floor=49&seed=20261215');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.floor === 49);
  await page.waitForTimeout(200);
  const st49 = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const cov49 = await inspectCanvasCoverage(page);
  expect(st49.phase).toBe('night_low');
  expect(st49.purpleMix).toBe(0);
  expect(cov49.nonEmptyRatio).toBeGreaterThan(0.95);

  // 59 层：深蓝高空 + 云/雁阵/小飞机
  await page.goto('/?scene=detail&floor=59&seed=20261215');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.floor === 59);
  await page.waitForTimeout(200);
  const st59 = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const cov59 = await inspectCanvasCoverage(page);
  expect(st59.phase).toBe('deep_blue');
  expect(st59.blueMix).toBe(1);
  expect(st59.purpleMix).toBe(0);
  expect(st59.skyActors).toContain('small_plane');
  expect(st59.skyActors).toContain('geese');
  // 真实像素验证：59 层深蓝天空的蓝通道显著高于红通道
  expect(cov59.skyAvgRgb[2]).toBeGreaterThan(cov59.skyAvgRgb[0] + 25);

  // 60 层：暗紫渐变 + 星星 + 双层大客机 + 摇晃大幅增加 + 60层大字
  await page.goto('/?scene=detail&floor=60&seed=20261215');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.floor === 60);
  await page.waitForTimeout(200);
  const st60 = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const cov60 = await inspectCanvasCoverage(page);
  expect(st60.phase).toBe('dark_purple');
  expect(st60.purpleMix).toBeGreaterThan(0.15);
  expect(st60.skyActors).toContain('jumbo_plane');
  expect(st60.bannerText).toBe('60层');
  expect(st60.swayAmpX).toBeGreaterThan(st59.swayAmpX * 1.7);
  expect(st60.swayMaxAngle).toBeGreaterThan(st59.swayMaxAngle * 2.0);
  // 真实像素验证：60 层天空红通道相对 59 层明显升高（从深蓝转向暗紫）
  expect(cov60.skyAvgRgb[0]).toBeGreaterThan(cov59.skyAvgRgb[0] + 4);

  expect(errors).toEqual([]);
});

test('失败 -> 重开耗时 < 300ms 且按钮交互零报错', async ({ page }) => {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await page.goto('/?scene=detail&floor=12&seed=20261215');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.floor === 12);

  // 验证右上角音乐/音效按钮切换正常
  const before = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const musicBtn = before.buttons.music;
  await page.mouse.click((musicBtn.left + musicBtn.right) / 2, (musicBtn.top + musicBtn.bottom) / 2);
  const afterMusic = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  expect(afterMusic.musicEnabled).toBe(!before.musicEnabled);

  // 触发坠落失败
  await page.evaluate(() => window.__SKYTOWER_DEBUG__.triggerTestGameOver());
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.status === 'gameover');

  const overState = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const restartBtn = overState.buttons.restart;
  expect(restartBtn.width).toBeGreaterThanOrEqual(88);
  expect(restartBtn.height).toBeGreaterThanOrEqual(88);

  // 真实点击「再来一局」测量端到端重开耗时 < 300ms
  const t0 = Date.now();
  await page.mouse.click((restartBtn.left + restartBtn.right) / 2, (restartBtn.top + restartBtn.bottom) / 2);
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.status === 'playing');
  const elapsedMs = Date.now() - t0;

  const restarted = await page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  expect(restarted.status).toBe('playing');
  expect(restarted.floor).toBe(0);
  expect(restarted.score).toBe(0);
  expect(elapsedMs).toBeLessThan(300);
  expect(restarted.lastRestartCostMs).toBeLessThan(50);
  expect(errors).toEqual([]);
});

test('Feed 忽略长按和拖回原点，只接受独立单击', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__?.getState()?.ctaRect);
  const state = () => page.evaluate(() => window.__SKYTOWER_DEBUG__.getState());
  const { ctaRect } = await state();
  const x = (ctaRect.left + ctaRect.right) / 2;
  const y = (ctaRect.top + ctaRect.bottom) / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(550);
  await page.mouse.up();
  await page.mouse.down();
  await page.mouse.move(x + 50, y);
  await page.mouse.move(x, y);
  await page.mouse.up();
  await page.waitForTimeout(120);
  expect((await state()).scene).toBe('feed');
  await page.touchscreen.tap(x, y);
  await page.waitForFunction(() => window.__SKYTOWER_DEBUG__.getState().scene === 'detail');
});

test('真实手机画布的点阵黄字在右侧，楼块金边、玻璃、蓝衣与三色键均可见', async ({ page }) => {
  for (const floor of [50, 60]) {
    await page.goto('/?scene=detail&floor=' + floor);
    await page.waitForFunction(f => window.__SKYTOWER_DEBUG__?.getState()?.floor === f, floor);
    const result = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const { width, height } = canvas;
      const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      const counts = {};
      let minX = width, maxY = 0, minY = height;
      for (let i = 0; i < data.length; i += 4) {
        const color = (data[i] << 16) + (data[i+1] << 8) + data[i+2];
        counts[color] = (counts[color] || 0) + 1;
        const y = Math.floor(i / 4 / width);
        if (color === 0xfadc05 && y > height * 0.35) {
          minX = Math.min(minX, i / 4 % width);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
      return { width, height, counts, minX, letterHeight: maxY - minY + 1 };
    });
    expect([result.width, result.height]).toEqual([780, 1688]);
    expect(result.minX).toBeGreaterThan(result.width * 0.60);
    expect(result.letterHeight).toBe(102);
    for (const color of [0xd18b13, 0x395366, 0x13aae9, 0xcf3028, 0x7285e4, 0x5ac331]) {
      expect(result.counts[color], color.toString(16)).toBeGreaterThan(32);
    }
  }
});
