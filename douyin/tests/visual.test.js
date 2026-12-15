import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { getSkyTransition } from '../shared/phases.js';
import { computeDetailLayout, computeFeedLayout, isRectInsideSafe, rectsOverlap } from '../shared/layout.js';
import { drawHero, drawPixelCloud, drawPlane, drawMilestoneBanner, drawPixelButton } from '../shared/pixel-art.js';
import { generateTower } from '../shared/generator.js';
import { createRng } from '../shared/rng.js';
import { PALETTE, PHYSICS } from '../shared/constants.js';

// 记录实际填充矩形的边界，未提供字体、路径和裁剪 API。
function measure(draw, colors) {
  const bounds = [];
  let scaleX = 1, scaleY = 1;
  draw({
    save() {}, restore() {}, translate() {},
    scale(x, y) { scaleX = x; scaleY = y; },
    fillRect(x, y, w, h) {
      if (!colors || colors.includes(this.fillStyle)) {
        bounds.push([scaleX * x, scaleY * y, scaleX * (x + w), scaleY * (y + h)]);
      }
    },
  });
  assert.ok(bounds.length);
  const min = i => Math.min(...bounds.map(r => r[i]));
  const max = i => Math.max(...bounds.map(r => r[i]));
  return [max(2) - min(0), max(3) - min(1)];
}

test('01、13、16 的双窗方楼约两人高，银檐宽度与落脚面一致', () => {
  const tower = generateTower(150, createRng(8));
  const { worldScale } = computeDetailLayout(390, 844);
  for (const block of tower) {
    assert.equal(block.w, block.panes / 2 * PHYSICS.BLOCK_H);
    if (block.floor >= 50) assert.equal(block.w, block.h);
  }
  const [, h] = measure(c => drawHero(c, { facing: 1, onGround: true, vx: 0 }, 0, 0, worldScale, false, 0));
  assert.ok(h >= 36 && h <= 44);
  assert.ok(tower[50].w * worldScale / h >= 1.6 && tower[50].w * worldScale / h <= 2.05);
});

test('02、07、12 的黄字包围盒、云朵、飞机尺寸和长尾迹', () => {
  for (const label of ['50层', '60层']) {
    const [w, h] = measure(c => drawMilestoneBanner(c, label, 0, 0, 0.5), ['#fadc05']);
    assert.ok(w >= 105 && w <= 125);
    assert.equal(h, 51);
  }
  assert.deepEqual(measure(c => drawPixelCloud(c, 0, 0)), [56, 14]);
  for (const [jumbo, size] of [[false, [44, 18]], [true, [58, 24]]]) {
    const draw = c => drawPlane(c, 0, 0, 1, jumbo);
    assert.deepEqual(measure(draw, ['#fffaff', '#cad9ea', '#528ed0']), size);
    assert.ok(measure(draw, ['#e0eaff'])[0] >= 200);
  }
});

test('参考色值与分层过渡：50 夜蓝、60 紫顶蓝底、78 暗紫', () => {
  assert.deepEqual(getSkyTransition(50).colors.top, [3, 12, 37]);
  assert.deepEqual(getSkyTransition(60).colors.band, [47, 20, 49]);
  assert.deepEqual(getSkyTransition(60).colors.bot, [12, 14, 35]);
  assert.deepEqual(getSkyTransition(78).colors.mid, [40, 18, 51]);
  assert.equal(PALETTE.gold, '#d18b13');
  assert.equal(PALETTE.glass, '#395366');
  assert.equal(PALETTE.shirt, '#13aae9');
});

test('大热区小键面：手机与非对称安全区下逐个校验所有按钮', () => {
  const asymmetric = {
    safeArea: { top: 44, bottom: 810 },
    avoidAreas: [{ left: 329, top: 360, right: 390, bottom: 720 }],
  };
  for (const [w, h, safe] of [[320,568], [375,667], [390,844], [390,844,asymmetric], [430,932]]) {
    const feed = computeFeedLayout(w,h,safe);
    const detail = computeDetailLayout(w,h,safe);
    const b = detail.buttons;
    for (const r of [feed.ctaRect, ...Object.values(b)]) {
      assert.ok(r.width >= 88 && r.height >= 88, r.id);
      assert.ok(isRectInsideSafe(r, detail.safe, detail.avoidAreas), r.id);
    }
    const common = [b.music, b.sfx, b.menu];
    for (const group of [[...common, b.rocket, b.left, b.right, b.jump], [...common, b.resume, b.restart]]) {
      group.forEach((a,i) => {
        for (const other of group.slice(i+1)) assert.equal(rectsOverlap(a, other), false, a.id + '/' + other.id);
      });
    }
    assert.deepEqual(measure(c => drawPixelButton(c,b.jump,'↑',PALETTE.gold)), [40,36]);
    assert.deepEqual(measure(c => drawPixelButton(c,b.menu,'主菜单',PALETTE.menu)), [56,26]);
  }
});

test('运行时与全部绘制模块无自由文本、外链、裁剪和系统字体绘字', () => {
  const root = new URL('../', import.meta.url);
  const files = ['index.html','main.js','layer-cache.js','pointer-coordinates.js','cloud-progress.js'];
  for (const dir of ['shared','scenes']) {
    for (const file of readdirSync(new URL(dir, root))) files.push(dir + '/' + file);
  }
  for (const file of files) {
    const code = readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(code, /\.(clip|fillText|strokeText)\s*\(|https?:\/\/|<(?:input|textarea)\b|\bprompt\s*\(/i, file);
  }
});
