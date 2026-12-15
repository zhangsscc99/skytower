// Feed 首屏场景（严格遵守抖音容器规范）：
// - 独立文件，与 detail.js 拆分
// - 仅独立单击（无拖动/滑动/长按/双击）
// - 可点区域 >= 88x88 CSS px，避开 avoidAreas，物理中轴居中
// - 无业务弹窗/Toast/二级面板
// - 坐标严格走 pointer-coordinates.js

import { pointerToCanvasUV } from '../pointer-coordinates.js';
import { PALETTE, PHYSICS } from '../shared/constants.js';
import { getSkyTransition } from '../shared/phases.js';
import { computeFeedLayout, isPointInRect } from '../shared/layout.js';
import {
  drawSkyGradient,
  drawPixelCloud,
  drawGeeseFlock,
  drawSmallPlane,
  drawBuildingBlock,
  drawHero,
  drawPixelButton,
  drawMilestoneBanner,
} from '../shared/pixel-art.js';

const FONT_STACK = '"NotoSansSCSubset", "PingFang SC", "Microsoft YaHei", sans-serif';

export function createFeedScene({ canvas, ctx, getSafeArea, progressStore, minFrameMs = 32, onEnterDetail, onFirstRender }) {
  let width = 390;
  let height = 844;
  let dpr = 1;
  let layout = computeFeedLayout(width, height, getSafeArea());
  let rafId = null;
  let running = false;
  let firstRendered = false;
  let lastTs = 0;
  let time = 0;
  let pressed = false;
  let downPoint = null;
  let lastRenderTs = 0;

  // 静态星星点（供预览背景偶发点缀）
  const previewStars = Array.from({ length: 24 }, (_, i) => ({
    u: ((i * 37 + 13) % 97) / 97,
    v: ((i * 53 + 7) % 61) / 100,
    size: i % 3 === 0 ? 3 : 2,
    phase: i * 0.9,
    speed: 2.2 + (i % 4) * 0.5,
    tint: i % 4 === 0 ? '#ffe8a3' : '#ffffff',
  }));

  const demoBlocks = [
    { floor: 49, w: 120, h: PHYSICS.BLOCK_H, panes: 4, angle: 0.01, hasSparkle: false, sway: { isHighSway: false } },
    { floor: 50, w: 92, h: PHYSICS.BLOCK_H, panes: 2, angle: -0.04, hasSparkle: true, sway: { isHighSway: false } },
    { floor: 51, w: 84, h: PHYSICS.BLOCK_H, panes: 2, angle: 0.05, hasSparkle: false, sway: { isHighSway: false } },
  ];

  function resize(nextW, nextH, nextDpr) {
    width = Math.max(1, Math.round(nextW));
    height = Math.max(1, Math.round(nextH));
    dpr = Math.min(2, Math.max(1, nextDpr || 1));
    layout = computeFeedLayout(width, height, getSafeArea());
    render();
  }

  function refreshSafeArea() {
    layout = computeFeedLayout(width, height, getSafeArea());
    render();
  }

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // 1. 满屏 12 阶像素深蓝天空背景（直接 fillRect，避免离屏大画布同步拷贝开销）
    const sky = getSkyTransition(50.8);
    drawSkyGradient(ctx, width, height, sky);

    // 2. 动态云朵、V 字大雁与带尾迹小飞机
    const cloudX1 = ((time * 16 + 70) % (width + 120)) - 60;
    const cloudX2 = ((time * 11 + width * 0.65) % (width + 120)) - 60;
    drawPixelCloud(ctx, cloudX1, layout.topInset + 108, 1.15, 0.9);
    drawPixelCloud(ctx, cloudX2, layout.topInset + 168, 0.9, 0.78);

    const planeX = width + 70 - ((time * 66) % (width + 200));
    drawSmallPlane(ctx, planeX, layout.topInset + 132, -1, 1.05);

    const geeseX = ((time * 38) % (width + 140)) - 70;
    drawGeeseFlock(ctx, geeseX, layout.topInset + 195, 1, time * 7, 1.15);

    // 3. 物理中轴居中的像素标题「摩天楼跳跃」
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 36px ${FONT_STACK}`;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.milestoneStroke;
    ctx.strokeText('摩天楼跳跃', layout.centerX, layout.titleY);
    const titleGrad = ctx.createLinearGradient(0, layout.titleY - 22, 0, layout.titleY + 22);
    titleGrad.addColorStop(0, '#fff27a');
    titleGrad.addColorStop(1, '#f2ab0a');
    ctx.fillStyle = titleGrad;
    ctx.fillText('摩天楼跳跃', layout.centerX, layout.titleY);

    ctx.font = `700 14px ${FONT_STACK}`;
    ctx.fillStyle = '#d4e7ff';
    const sub = progressStore.bestFloor > 0 ? `历史最高 第 ${progressStore.bestFloor} 层 · 挑战 60 层星空` : '冲上 50 层深蓝 · 挑战 60 层摇晃星空';
    ctx.fillText(sub, layout.centerX, layout.titleY + 34);
    ctx.restore();

    // 4. 中央演示塔楼（黄色粗边蓝窗楼房块 + 跳跃的红帽红披风小人）
    const scale = Math.min(1.08, Math.max(0.82, layout.usableW / 320));
    const baseY = layout.towerBaseY;
    const b0 = demoBlocks[0];
    const b1 = demoBlocks[1];
    const b2 = demoBlocks[2];

    const sway1 = Math.sin(time * 2.1) * 10 * scale;
    const sway2 = Math.sin(time * 2.4 + 1.3) * 14 * scale;
    b1.angle = Math.sin(time * 2.1) * 0.055;
    b2.angle = Math.sin(time * 2.4 + 1.3) * 0.08;

    drawBuildingBlock(ctx, b0, layout.towerCenterX, baseY - 48 * scale, scale, time);
    drawBuildingBlock(ctx, b1, layout.towerCenterX - 36 * scale + sway1, baseY - 128 * scale, scale, time);
    drawBuildingBlock(ctx, b2, layout.towerCenterX + 42 * scale + sway2, baseY - 206 * scale, scale, time);

    // 小人在楼块上方欢快弹跳预览
    const hopPhase = (time * 1.45) % 1;
    const hopArc = Math.sin(hopPhase * Math.PI) * 52 * scale;
    const heroX = layout.towerCenterX - 36 * scale + sway1 + (hopPhase - 0.5) * 20 * scale;
    const heroY = baseY - 128 * scale - hopArc;
    drawHero(
      ctx,
      {
        facing: 1,
        onGround: hopArc < 3,
        squash: hopArc < 4 ? -0.15 : 0.14,
        capePhase: time * 10,
      },
      heroX,
      heroY,
      scale * 1.15,
      false,
      time,
    );

    // 右侧里程碑预告标识（避开上方楼块无遮挡）
    drawMilestoneBanner(ctx, '50层', layout.centerX + Math.min(92, layout.usableW * 0.3), baseY - 266 * scale, 0.5);

    // 5. 物理中轴居中大按钮（>= 88x88 CSS px，独立单击进入详情页）
    drawPixelButton(ctx, layout.ctaRect, {
      label: '开始攀爬',
      subLabel: '点击进入挑战',
      bg: '#e89610',
      border: '#fff08a',
      textColor: '#ffffff',
      pressed,
      fontSize: 22,
    });

    if (!firstRendered) {
      firstRendered = true;
      onFirstRender?.();
    }
  }

  // Feed 严格只接受独立单击（pointerdown -> pointerup 位移小、无拖动/长按/双击）
  function onPointerDown(event) {
    const uv = pointerToCanvasUV(event, canvas);
    if (!uv) return;
    const x = uv.x * width;
    const y = uv.y * height;
    if (isPointInRect(x, y, layout.ctaRect)) {
      pressed = true;
      downPoint = { x, y, pointerId: event.pointerId };
      render();
    }
  }

  function onPointerUp(event) {
    if (!downPoint || (event.pointerId !== undefined && event.pointerId !== downPoint.pointerId)) {
      pressed = false;
      downPoint = null;
      return;
    }
    const uv = pointerToCanvasUV(event, canvas);
    const wasDown = downPoint;
    pressed = false;
    downPoint = null;
    render();

    if (!uv) return;
    const x = uv.x * width;
    const y = uv.y * height;
    const dist = Math.hypot(x - wasDown.x, y - wasDown.y);
    if (dist <= 16 && isPointInRect(x, y, layout.ctaRect)) {
      onEnterDetail();
    }
  }

  function onPointerCancel() {
    pressed = false;
    downPoint = null;
    render();
  }

  function tick(ts) {
    if (!running) return;
    // Feed 预览动画保持轻负载（默认 >= 34ms 间隔，软件光栅下 >= 42ms）
    const gap = Math.max(34, minFrameMs);
    if (lastRenderTs && ts - lastRenderTs < gap) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    lastRenderTs = ts;
    const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0.034;
    lastTs = ts;
    time += dt;
    render();
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    lastTs = 0;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    render();
    rafId = requestAnimationFrame(tick);
  }

  function pause() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function resume() {
    if (running) return;
    running = true;
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function destroy() {
    pause();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
  }

  function getDebugState() {
    return {
      scene: 'feed',
      width,
      height,
      dpr,
      centerX: layout.centerX,
      ctaRect: layout.ctaRect,
      bestFloor: progressStore.bestFloor,
    };
  }

  return {
    start,
    pause,
    resume,
    destroy,
    resize,
    refreshSafeArea,
    getDebugState,
  };
}
