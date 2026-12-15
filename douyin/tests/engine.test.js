// 零依赖核心规则单测（运行方式：cd douyin && npm test）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRng } from '../shared/rng.js';
import { getPhaseId, getSkyTransition, getSwaySpec, PHASE_IDS } from '../shared/phases.js';
import { generateTower, isPlatformReachable, evaluatePlatformPose } from '../shared/generator.js';
import { createGameEngine, GAME_STATUS } from '../shared/game-engine.js';
import { createProgressStore, mergeProgress } from '../shared/storage.js';
import {
  computeFeedLayout,
  computeDetailLayout,
  rectsOverlap,
  isRectInsideSafe,
} from '../shared/layout.js';
import { WORLD_W } from '../shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const douyinRoot = path.resolve(__dirname, '..');

test('平台生成器：多种子 0..150 层每块平台均在物理跳跃可达包络且不越界', () => {
  const seeds = [1, 42, 20261215, 999983, 123456789];
  for (const seed of seeds) {
    const rng = createRng(seed);
    const tower = generateTower(150, rng);
    assert.equal(tower.length, 151);

    for (let i = 1; i < tower.length; i++) {
      const prev = tower[i - 1];
      const curr = tower[i];
      assert.equal(curr.floor, i);
      assert.ok(
        isPlatformReachable(prev, curr),
        `seed=${seed} floor=${i - 1}->${i} 不可达: prev=(${prev.baseX},${prev.baseY},w=${prev.w}) curr=(${curr.baseX},${curr.baseY},w=${curr.w})`,
      );
      // 含最大摇晃偏移后中心点仍在世界边界内
      const maxLeft = curr.baseX - curr.sway.ampX - curr.w * 0.5;
      const maxRight = curr.baseX + curr.sway.ampX + curr.w * 0.5;
      assert.ok(maxLeft >= 0, `seed=${seed} floor=${i} 左侧越界 ${maxLeft}`);
      assert.ok(maxRight <= WORLD_W, `seed=${seed} floor=${i} 右侧越界 ${maxRight}`);
    }
  }
});

test('阶段阈值精确：50层深蓝+云/雁/小飞机，60层渐变暗紫+星星+双层大客机', () => {
  // <50 基础夜空
  for (const f of [0, 10, 49]) {
    assert.equal(getPhaseId(f), PHASE_IDS.NIGHT_LOW);
    const sky = getSkyTransition(f);
    assert.equal(sky.phase, PHASE_IDS.NIGHT_LOW);
    assert.equal(sky.features.geese, false);
    assert.equal(sky.features.smallPlane, false);
    assert.equal(sky.features.jumboPlane, false);
    assert.equal(sky.features.stars, false);
  }

  // 50 <= floor < 60 深蓝 + 云 + 大雁 + 小飞机
  for (const f of [50, 55, 59]) {
    assert.equal(getPhaseId(f), PHASE_IDS.DEEP_BLUE);
    const sky = getSkyTransition(f);
    assert.equal(sky.phase, PHASE_IDS.DEEP_BLUE);
    assert.equal(sky.features.clouds, true);
    assert.equal(sky.features.geese, true);
    assert.equal(sky.features.smallPlane, true);
    assert.equal(sky.features.jumboPlane, false);
    assert.equal(sky.features.stars, false);
  }

  // >=60 暗紫 + 星星 + 双层大客机
  for (const f of [60, 65, 80]) {
    assert.equal(getPhaseId(f), PHASE_IDS.DARK_PURPLE);
    const sky = getSkyTransition(f);
    assert.equal(sky.phase, PHASE_IDS.DARK_PURPLE);
    assert.equal(sky.features.jumboPlane, true);
    assert.equal(sky.features.stars, true);
    assert.ok(sky.features.starAlpha > 0.35, `floor=${f} 星星透明度应可见`);
  }

  // 验证 59->66 暗紫过渡连续（渐变而非硬切）
  const samples = [];
  for (let f = 59.0; f <= 66.0 + 1e-9; f += 0.5) {
    samples.push(getSkyTransition(f));
  }
  assert.equal(samples[0].purpleMix, 0);
  assert.ok(samples[samples.length - 1].purpleMix === 1);
  for (let i = 1; i < samples.length; i++) {
    const delta = samples[i].purpleMix - samples[i - 1].purpleMix;
    assert.ok(delta >= 0, 'purpleMix 必须单调非降');
    assert.ok(delta < 0.25, `0.5 层步长内 purpleMix 跳跃过大 (${delta})，非平滑渐变`);
  }
  // 在第 60 层已经进入渐变（能被肉眼与色板感知）
  const at60 = getSkyTransition(60);
  const at59 = getSkyTransition(59);
  assert.ok(at60.purpleMix > 0.15 && at60.purpleMix < 0.45, `floor=60 purpleMix=${at60.purpleMix}`);
  assert.ok(at60.colors.top[0] > at59.colors.top[0], '60层天空红通道应开始向暗紫偏移');
});

test('平台摇晃幅度：60层显著骤增，且 60->75 单调上升并有可通关上界', () => {
  const s5 = getSwaySpec(5);
  const s49 = getSwaySpec(49);
  const s59 = getSwaySpec(59);
  const s60 = getSwaySpec(60);
  const s70 = getSwaySpec(70);
  const s90 = getSwaySpec(90);

  assert.equal(s5.ampX, 0, '前 5 层教学保护区应稳定无摇晃');
  assert.ok(s59.ampX >= s49.ampX);
  assert.ok(s60.ampX >= s59.ampX * 1.7, `60层横向摇晃(${s60.ampX})应相对59层(${s59.ampX})大幅增加`);
  assert.ok(s60.maxAngle >= s59.maxAngle * 2.0, `60层倾角(${s60.maxAngle})应相对59层(${s59.maxAngle})大幅增加`);
  assert.equal(s60.isHighSway, true);
  assert.equal(s59.isHighSway, false);

  // 60 -> 75 单调且有上界
  let prevAmp = s60.ampX;
  let prevAng = s60.maxAngle;
  for (let f = 61; f <= 80; f++) {
    const s = getSwaySpec(f);
    assert.ok(s.ampX >= prevAmp, `floor=${f} ampX 应单调不降`);
    assert.ok(s.maxAngle >= prevAng, `floor=${f} maxAngle 应单调不降`);
    assert.ok(s.ampX <= 34, `floor=${f} ampX 必须受上界约束以保证可通关`);
    assert.ok(s.maxAngle <= 0.26, `floor=${f} maxAngle 必须受上界约束`);
    prevAmp = s.ampX;
    prevAng = s.maxAngle;
  }
  assert.ok(s70.ampX > s60.ampX);
  assert.equal(s90.ampX, getSwaySpec(75).ampX, '75层后保持可通关上界');
});

test('摇晃平台位置求解与落地碰撞在判定带内', () => {
  const rng = createRng(777);
  const tower = generateTower(65, rng);
  const p62 = tower[62];
  const pose0 = evaluatePlatformPose(p62, 0);
  const pose1 = evaluatePlatformPose(p62, 0.7);
  assert.notEqual(pose0.x, pose1.x, '62层平台随时间应明显横向摇晃');
  assert.notEqual(pose0.angle, pose1.angle, '62层平台随时间应明显倾斜');
  assert.ok(Math.abs(pose1.x - p62.baseX) <= p62.sway.ampX + 1e-6);
  assert.ok(Math.abs(pose1.angle) <= p62.sway.maxAngle + 1e-6);
});

test('核心玩法状态机：真实跳跃攀爬、火箭推进、50/60里程碑、失败与极速重置', () => {
  const events = [];
  const engine = createGameEngine({
    seed: 20261215,
    startFloor: 0,
    onEvent: (t, p) => events.push({ t, p }),
  });

  assert.equal(engine.state.floor, 0);
  assert.equal(engine.state.score, 0);

  // 模拟玩家朝下一块平台连续起跳，攀登至少 6 层
  for (let stepIdx = 0; stepIdx < 700 && engine.state.maxFloor < 6; stepIdx++) {
    const hero = engine.state.hero;
    const target = engine.state.platforms[engine.state.maxFloor + 1];
    if (hero.onGround) {
      engine.requestJump(target.x);
    }
    engine.step(1 / 60);
  }
  assert.ok(engine.state.maxFloor >= 6, `应能顺利跳上至少6层，实际=${engine.state.maxFloor}`);
  assert.ok(engine.state.score >= 60, `得分应随楼层上升，实际=${engine.state.score}`);

  // 测试火箭道具推进 +5 层
  const floorBeforeRocket = engine.state.maxFloor;
  assert.equal(engine.activateRocket(), true);
  for (let i = 0; i < 60; i++) engine.step(1 / 60);
  assert.ok(engine.state.maxFloor >= floorBeforeRocket + 5, '火箭应稳定推进至少 5 层');

  // 测试从 49 层跳上 50 层触发 50层 里程碑
  engine.reset({ startFloor: 49 });
  assert.equal(engine.getSnapshot().phase, PHASE_IDS.NIGHT_LOW);
  assert.equal(engine.activateRocket(), true);
  for (let i = 0; i < 60; i++) engine.step(1 / 60);
  assert.ok(engine.state.maxFloor >= 54);
  assert.equal(engine.getSnapshot().phase, PHASE_IDS.DEEP_BLUE);
  assert.ok(events.some((e) => e.t === 'milestone' && e.p.floor === 50), '应触发 50 层里程碑事件');

  // 测试从 59 层跨入 60 层触发 60层 里程碑
  engine.reset({ startFloor: 59 });
  assert.equal(engine.getSnapshot().phase, PHASE_IDS.DEEP_BLUE);
  assert.equal(engine.activateRocket(), true);
  for (let i = 0; i < 60; i++) engine.step(1 / 60);
  assert.ok(engine.state.maxFloor >= 64);
  assert.equal(engine.getSnapshot().phase, PHASE_IDS.DARK_PURPLE);
  assert.ok(events.some((e) => e.t === 'milestone' && e.p.floor === 60), '应触发 60 层里程碑事件');

  // 测试 60+ 强摇晃阶段仍可用普通跳跃持续通关（60 -> 66 层，不依赖火箭）
  engine.reset({ startFloor: 60, seed: 20261215 });
  for (let stepIdx = 0; stepIdx < 1200 && engine.state.maxFloor < 66; stepIdx++) {
    const hero = engine.state.hero;
    const target = engine.state.platforms[engine.state.maxFloor + 1];
    if (hero.onGround && target) {
      // 预判下一帧目标平台大致中心并起跳
      engine.requestJump(target.x);
    }
    engine.step(1 / 60);
    if (engine.state.status === GAME_STATUS.GAMEOVER) break;
  }
  assert.ok(engine.state.maxFloor >= 66, `60层强摇晃后仍应可正常跳上66层，实际=${engine.state.maxFloor}`);

  // 测试坠落失败 -> 同步极速重置
  engine.state.hero.onGround = false;
  engine.state.hero.y = engine.state.cameraY + engine.state.viewHeight + 80;
  engine.step(1 / 60);
  assert.equal(engine.state.status, GAME_STATUS.GAMEOVER);

  const t0 = performance.now();
  engine.reset({ startFloor: 0 });
  const costMs = performance.now() - t0;
  assert.equal(engine.state.status, GAME_STATUS.PLAYING);
  assert.equal(engine.state.floor, 0);
  assert.equal(engine.state.score, 0);
  assert.ok(costMs < 50, `重置耗时应远小于 300ms，实际=${costMs}ms`);
});

test('存档持久化：localStorage 合并保存、恢复与损坏数据容错', () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  const storeA = createProgressStore({ storage: mockStorage, enableCloud: false });
  assert.equal(storeA.bestFloor, 0);
  assert.equal(storeA.record(18, 260), true);
  assert.equal(storeA.record(12, 180), false); // 较小值不覆盖
  assert.equal(storeA.bestFloor, 18);
  assert.equal(storeA.bestScore, 260);

  // 重新实例化可恢复
  const storeB = createProgressStore({ storage: mockStorage, enableCloud: false });
  assert.equal(storeB.bestFloor, 18);
  assert.equal(storeB.bestScore, 260);

  // 合并辅助函数取较大值
  const merged = mergeProgress({ bestFloor: 62, bestScore: 900 }, { bestFloor: 48, bestScore: 1200 });
  assert.deepEqual(merged, { bestFloor: 62, bestScore: 1200 });

  // 损坏 JSON 自动容错
  mem.set('skytower_douyin_progress_v1', '{broken-json');
  const storeC = createProgressStore({ storage: mockStorage, enableCloud: false });
  assert.equal(storeC.bestFloor, 0);
});

test('安全区与物理中轴居中：无宿主与抖音非对称 avoidAreas 下均不偏左、热区合规不重叠', () => {
  const safeCases = [
    { name: 'plain-browser', snapshot: null },
    {
      name: 'douyin-asymmetric-feed',
      snapshot: {
        safeArea: { left: 0, top: 44, right: 390, bottom: 810, width: 390, height: 766 },
        avoidAreas: [
          { left: 0, top: 0, right: 390, bottom: 54, width: 390, height: 54 }, // 顶部状态栏
          { left: 329, top: 360, right: 390, bottom: 720, width: 61, height: 360 }, // 右侧互动栏
          { left: 0, top: 750, right: 390, bottom: 844, width: 390, height: 94 }, // 底部文案栏
        ],
        hasAvoidAreas: true,
      },
    },
  ];

  for (const tc of safeCases) {
    const feed = computeFeedLayout(390, 844, tc.snapshot);
    // 物理中轴居中偏差 <= 1%
    const ctaMid = (feed.ctaRect.left + feed.ctaRect.right) / 2;
    assert.ok(Math.abs(ctaMid - 195) <= 2, `${tc.name} Feed CTA 偏离物理中轴: ${ctaMid}`);
    assert.ok(feed.ctaRect.width >= 88 && feed.ctaRect.height >= 88, `${tc.name} Feed CTA 必须 >=88x88`);
    assert.ok(isRectInsideSafe(feed.ctaRect, feed.safe, feed.avoidAreas), `${tc.name} Feed CTA 落入避让区`);

    const detail = computeDetailLayout(390, 844, tc.snapshot);
    const towerMid = detail.worldOffsetX + (WORLD_W * detail.worldScale) / 2;
    assert.ok(Math.abs(towerMid - 195) <= 1, `${tc.name} Detail 塔楼偏离物理中轴: ${towerMid}`);

    // 主操控区热区 >=88x88 且两两互不重叠，均在安全区内
    const mainButtons = [detail.buttons.left, detail.buttons.right, detail.buttons.jump];
    for (const btn of mainButtons) {
      assert.ok(btn.width >= 88 && btn.height >= 88, `${tc.name} ${btn.id} 必须 >=88x88`);
      assert.ok(isRectInsideSafe(btn, detail.safe, detail.avoidAreas), `${tc.name} ${btn.id} 落入避让区`);
    }
    const allTopButtons = [detail.buttons.music, detail.buttons.sfx, detail.buttons.menu];
    for (const btn of allTopButtons) {
      assert.ok(isRectInsideSafe(btn, detail.safe, detail.avoidAreas), `${tc.name} ${btn.id} 落入避让区`);
    }
    const allInteractive = [...mainButtons, ...allTopButtons, detail.buttons.rocket];
    for (let i = 0; i < allInteractive.length; i++) {
      for (let j = i + 1; j < allInteractive.length; j++) {
        assert.equal(
          rectsOverlap(allInteractive[i], allInteractive[j]),
          false,
          `${tc.name} 按钮重叠: ${allInteractive[i].id} & ${allInteractive[j].id}`,
        );
      }
    }
  }
});

test('容器硬规静态校验：零 ctx.clip()、双场景文件存在、运行代码零外链', () => {
  const runtimeFiles = [
    'main.js',
    'scenes/feed.js',
    'scenes/detail.js',
    'shared/constants.js',
    'shared/rng.js',
    'shared/phases.js',
    'shared/generator.js',
    'shared/game-engine.js',
    'shared/layout.js',
    'shared/pixel-art.js',
    'shared/audio.js',
    'shared/storage.js',
  ];

  for (const rel of runtimeFiles) {
    const abs = path.join(douyinRoot, rel);
    assert.ok(fs.existsSync(abs), `缺少必要文件: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.equal(/\.clip\s*\(/.test(content), false, `${rel} 禁止使用 ctx.clip()`);
    assert.equal(/https?:\/\//.test(content), false, `${rel} 禁止包含外链 URL`);
  }

  const mainJs = fs.readFileSync(path.join(douyinRoot, 'main.js'), 'utf8');
  assert.ok(mainJs.includes('deferFeedReady'), 'main.js 必须调用 dy.deferFeedReady()');
  assert.ok(mainJs.includes('onLifecycleChange'), 'main.js 必须注册 dy.onLifecycleChange');
  assert.equal(mainJs.includes('visibilitychange'), false, '禁止绕过 dy.onLifecycleChange 单独监听 visibilitychange');

  const feedJs = fs.readFileSync(path.join(douyinRoot, 'scenes/feed.js'), 'utf8');
  const detailJs = fs.readFileSync(path.join(douyinRoot, 'scenes/detail.js'), 'utf8');
  assert.ok(feedJs.includes('pointerToCanvasUV'), 'feed.js 必须使用 pointer-coordinates.js');
  assert.ok(detailJs.includes('pointerToCanvasUV'), 'detail.js 必须使用 pointer-coordinates.js');
});
