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
  drawPlane,
  drawBuildingBlock,
  drawHero,
  drawPixelButton,
  drawMilestoneBanner,
} from '../shared/pixel-art.js';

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

  const base = { floor: 50, panes: 2, angle: 0, hasSparkle: true };
  const target = { floor: 51, panes: 2, angle: 0 };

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

    drawSkyGradient(ctx, width, height, getSkyTransition(50));
    drawPixelCloud(ctx, (width * 0.25 + time * 9) % (width + 60) - 30, height * 0.12);
    drawPlane(ctx, width + 60 - ((width * 0.48 + time * 58) % (width + 120)), height * 0.22, -1);
    drawGeeseFlock(ctx, (width * 0.36 + time * 36) % (width + 120) - 60, height * 0.39, 1, time * 7);

    const scale = Math.min(1.28, layout.usableW / 272, height / 615);
    const baseY = layout.ctaRect.top - 88;
    const sway = Math.sin(time * 1.7);
    const x = layout.centerX;
    target.angle = -sway * 0.15;
    base.angle = -sway * 0.026;
    drawBuildingBlock(ctx, target, x + sway * 55, baseY * 0.43, scale, time, true);
    drawBuildingBlock(ctx, base, x, baseY, scale, time, false,
      Math.ceil((height - baseY) / (PHYSICS.BLOCK_H * scale)));
    const phase = (time * 0.56) % 1;
    const arc = Math.max(0, Math.sin(phase * Math.PI * 1.4));
    const unit = layout.usableW >= 320 ? 3 : 2;
    drawMilestoneBanner(ctx, '50层', x + layout.usableW / 2 - 22 * unit, baseY * 0.72, 0.5, unit);
    drawHero(ctx, { facing: 1, onGround: !arc, vy: phase > 0.36 ? 1 : -1 },
      x, baseY - arc * baseY * 0.2, scale, false, time);
    drawPixelButton(ctx, layout.ctaRect, '开始', PALETTE.menu, pressed);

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
    if (downPoint || event.isPrimary === false) return onPointerCancel();
    if (isPointInRect(x, y, layout.ctaRect)) {
      pressed = true;
      downPoint = { x, y, pointerId: event.pointerId, time: event.timeStamp };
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
    if (event.timeStamp - wasDown.time < 500 && dist <= 16 && isPointInRect(x, y, layout.ctaRect)) {
      onEnterDetail();
    }
  }

  function onPointerMove(event) {
    if (!downPoint) return;
    const uv = pointerToCanvasUV(event, canvas);
    if (!uv || Math.hypot(uv.x * width - downPoint.x, uv.y * height - downPoint.y) > 16) onPointerCancel();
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
    canvas.addEventListener('pointermove', onPointerMove);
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
    canvas.removeEventListener('pointermove', onPointerMove);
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
