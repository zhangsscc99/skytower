// Detail 详情页真玩法场景（对应 openplay.json 的 detailEntry: "scenes/detail.js"）
// - 禁用画布裁剪接口，纯矩形分段与像素精灵绘制
// - 坐标严格走 pointer-coordinates.js
// - 物理中轴居中 + safeArea/avoidAreas 避让
// - 底部大触控区（左/右/跳均 >=88x88）+ 画布单指直点起跳 + 桌面键盘支持
// - 失败极速重开 <300ms（无确认弹窗）

import { pointerToCanvasUV } from '../pointer-coordinates.js';
import { createLayerCache } from '../layer-cache.js';
import { lettering } from '../shared/lettering.js';
import { PALETTE, PHYSICS } from '../shared/constants.js';
import { getSkyTransition } from '../shared/phases.js';
import { createGameEngine, GAME_STATUS } from '../shared/game-engine.js';
import { computeDetailLayout, isPointInRect, screenToWorldX, worldToScreen } from '../shared/layout.js';
import {
  drawSkyGradient,
  drawStars,
  drawSkyActors,
  drawBuildingBlock,
  drawHero,
  drawPassenger,
  towerAngle,
  drawPixelButton,
  drawMilestoneBanner,
  drawScoreBadge,
  drawRocketHud,
  drawCombo,
  drawTutorialArrow,
} from '../shared/pixel-art.js';

export function createDetailScene({
  canvas,
  ctx,
  getSafeArea,
  audio,
  progressStore,
  initialFloor = 0,
  seed = 20261215,
  minFrameMs = 15,
  onReturnFeed,
}) {
  let width = 390;
  let height = 844;
  let dpr = 1;
  let layout = computeDetailLayout(width, height, getSafeArea());
  let running = false;
  let rafId = null;
  let lastTs = 0;
  let lastRenderTs = 0;
  let renderedPrevFrame = false;
  let slowPaintStreak = 0;
  let useEcoCadence = false;
  let cachedHudKey = '';
  let recoveryFloor = null;
  const hudCache = createLayerCache();

  // 活跃多点触控映射：pointerId -> buttonId
  const activePointers = new Map();
  let lastRestartCostMs = 0;

  const engine = createGameEngine({
    seed,
    startFloor: initialFloor,
    viewHeight: layout.worldViewHeight,
    onEvent(type, payload) {
      if (type === 'jump') audio.playSfx('jump');
      else if (type === 'land') audio.playSfx('land');
      else if (type === 'milestone') audio.playSfx('milestone');
      else if (type === 'rocket') audio.playSfx('rocket');
      else if (type === 'floor') {
        progressStore.record(payload.floor, payload.score);
        audio.setPhase(getSkyTransition(payload.floor).phase);
      } else if (type === 'gameover') {
        progressStore.record(payload.floor, payload.score);
        audio.playSfx('gameover');
      } else if (type === 'reset') {
        audio.setPhase(getSkyTransition(payload.floor).phase);
      }
    },
  });

  function syncInputFromPointers() {
    let left = false;
    let right = false;
    for (const btnId of activePointers.values()) {
      if (btnId === 'left') left = true;
      if (btnId === 'right') right = true;
    }
    engine.setInput('left', left);
    engine.setInput('right', right);
  }

  function triggerRestart(nextFloor = 0) {
    const t0 = performance.now();
    activePointers.clear();
    recoveryFloor = null;
    engine.reset({ startFloor: nextFloor });
    engine.setViewHeight(layout.worldViewHeight);
    render();
    lastRestartCostMs = Number((performance.now() - t0).toFixed(2));
    audio.playSfx('click');
  }

  function resize(nextW, nextH, nextDpr) {
    width = Math.max(1, Math.round(nextW));
    height = Math.max(1, Math.round(nextH));
    dpr = Math.min(2, Math.max(1, nextDpr || 1));
    layout = computeDetailLayout(width, height, getSafeArea());
    hudCache.resize(width, height, dpr);
    cachedHudKey = '';
    engine.setViewHeight(layout.worldViewHeight);
    render();
  }

  function refreshSafeArea() {
    layout = computeDetailLayout(width, height, getSafeArea());
    cachedHudKey = '';
    engine.setViewHeight(layout.worldViewHeight);
    render();
  }

  function render() {
    const st = engine.state;
    const sky = getSkyTransition(st.heightFloor);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    drawSkyGradient(ctx, width, height, sky);
    drawStars(ctx, width, height, sky, st.stars, st.time, -st.cameraY * 0.08);
    drawSkyActors(ctx, st, sky, layout);

    const floor = st.maxFloor;
    // 若失足落到上一层，向下露出这层的屋顶，避免站在操作键后面。
    // 只改变取景，失败线仍由引擎的单向相机判定。
    if (st.rocketTargetPlat || (st.hero.onGround && st.hero.standingFloor === floor)) recoveryFloor = null;
    const drop = st.hero.y - st.platforms[floor].y;
    if (floor > 0 && drop > 10) recoveryFloor = floor - 1;
    const active = st.platforms[recoveryFloor ?? floor];
    const cameraY = st.cameraY + (recoveryFloor === null ? 0 : Math.max(0, Math.min(90, drop - 10)));
    const top = worldToScreen(active.x, active.y, cameraY, layout);
    const depth = Math.max(0, Math.ceil((height - top.y) / (PHYSICS.BLOCK_H * layout.worldScale)));
    if (floor >= 60) drawPassenger(ctx, width, top.x, top.y, st.time);
    drawBuildingBlock(ctx, active, top.x, top.y, layout.worldScale, st.time, false, depth);
    const next = st.platforms[active.floor + 1];
    const target = worldToScreen(next.x, next.y, cameraY, layout);
    // 下落接近目标时空钩回收，错过楼顶后再挂回，平台本身仍在真实落点。
    const release = !st.hero.onGround && st.hero.vy > 0 && st.hero.y < next.y
      ? Math.max(0, 1 - (next.y - st.hero.y) / 36) : 0;
    drawBuildingBlock(ctx, next, target.x, target.y, layout.worldScale, st.time, true, 0, release);

    // 首 3 层零说明教学指向箭头
    if (st.status === GAME_STATUS.PLAYING && st.maxFloor < 3) {
      drawTutorialArrow(ctx, target.x, target.y, st.time);
    }

    // 像素粒子与加分飘字
    for (const pt of st.particles) {
      const sp = worldToScreen(pt.x, pt.y, cameraY, layout);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      const sz = Math.max(2, Math.round(pt.size * layout.worldScale));
      ctx.fillRect(Math.round(sp.x - sz / 2), Math.round(sp.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;

    const heroPos = worldToScreen(st.hero.x, st.hero.y, cameraY, layout);
    if (st.hero.onGround) {
      const support = st.platforms[st.hero.standingFloor];
      heroPos.y += (st.hero.x - support.x) * Math.tan(towerAngle(support)) * layout.worldScale;
    }
    for (const ft of st.floatingTexts) {
      const pos = worldToScreen(ft.x, ft.y, cameraY, layout);
      ctx.globalAlpha = ft.life / ft.maxLife;
      lettering(ctx, ft.text, pos.x, pos.y, 2, ft.color);
    }
    ctx.globalAlpha = 1;
    if (st.banner) {
      const progress = 1 - st.banner.timer / st.banner.maxTimer;
      const unit = layout.usableW < 320 ? 2 : 3;
      drawMilestoneBanner(ctx, st.banner.text, layout.centerX + layout.usableW / 2 - 21 * unit,
        layout.playBottomY * 0.64, progress, unit);
    }

    drawHero(ctx, st.hero, heroPos.x, heroPos.y, layout.worldScale, st.rocketActiveTimer > 0, st.time);
    const buttons = layout.buttons;
    const pressed = [...activePointers.values()];
    const hudKey = [floor, st.score, st.rocketCharges, st.rocketProgress,
      audio.musicEnabled, audio.sfxEnabled, st.status, ...pressed].join('|');
    if (hudKey !== cachedHudKey) {
      cachedHudKey = hudKey;
      const h = hudCache.ctx;
      h.setTransform(dpr, 0, 0, dpr, 0, 0);
      h.clearRect(0, 0, width, height);
      lettering(h, floor, layout.hudTopLeft.x + 28, layout.topInset + 25, 2, PALETTE.yellow);
      drawPixelButton(h, buttons.music, '音乐', audio.musicEnabled ? PALETTE.music : PALETTE.off);
      drawPixelButton(h, buttons.sfx, '音效', audio.sfxEnabled ? PALETTE.sfx : PALETTE.off);
      drawPixelButton(h, buttons.menu, st.status === GAME_STATUS.PAUSED ? '继续' : '主菜单', PALETTE.menu);
      drawRocketHud(h, buttons.rocket, floor, st.rocketCharges, st.rocketProgress);
      drawScoreBadge(h, layout.hudScoreRight.x, layout.hudScoreRight.y, st.score);
      for (const [id, glyph] of [['left','◄'], ['right','►'], ['jump','↑']]) {
        drawPixelButton(h, buttons[id], glyph, id === 'jump' ? '#da8714' : '#405c93', pressed.includes(id));
      }
    }
    hudCache.restore(ctx, { left: 0, top: 0, right: width, bottom: buttons.menu.bottom });
    hudCache.restore(ctx, { left: 0, top: buttons.rocket.top, right: width, bottom: height });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const fraction = 1 - (st.time - st.lastFloorTime) / PHYSICS.COMBO_WINDOW_SEC;
    if (st.combo > 1 && fraction > 0) {
      drawCombo(ctx, layout.centerX - 14, layout.topInset + 31, fraction, st.combo);
    } else if (st.banner?.text === '60层') {
      drawCombo(ctx, layout.centerX - 14, layout.topInset + 31, st.banner.timer / st.banner.maxTimer, 1);
    }

    if (st.status !== GAME_STATUS.PLAYING) {
      const paused = st.status === GAME_STATUS.PAUSED;
      ctx.fillStyle = 'rgba(6, 10, 22, 0.72)';
      ctx.fillRect(0, 0, width, height);
      const y = buttons.resume.top - 56;
      lettering(ctx, paused ? '暂停' : floor + '层', layout.centerX, y, 3, PALETTE.yellow);
      if (paused) drawPixelButton(ctx, buttons.resume, '继续', PALETTE.menu);
      else lettering(ctx, String(st.score).padStart(5, '0'), layout.centerX, y + 54, 3);
      drawPixelButton(ctx, buttons.restart, paused ? '重新开始' : '再来一局', '#d58213');
    }
  }

  function handlePointerDown(event) {
    audio.unlock();
    const uv = pointerToCanvasUV(event, canvas);
    if (!uv) return;
    const x = uv.x * width;
    const y = uv.y * height;
    const pid = event.pointerId ?? 0;
    const st = engine.state;
    const btns = layout.buttons;

    // 1. 右上角三按钮任何状态都可点
    if (isPointInRect(x, y, btns.music)) {
      audio.toggleMusic();
      render();
      return;
    }
    if (isPointInRect(x, y, btns.sfx)) {
      audio.toggleSfx();
      render();
      return;
    }
    if (isPointInRect(x, y, btns.menu)) {
      audio.playSfx('click');
      if (st.status === GAME_STATUS.GAMEOVER) {
        if (onReturnFeed) onReturnFeed();
        else triggerRestart(0);
      } else {
        engine.setPaused(st.status !== GAME_STATUS.PAUSED);
      }
      render();
      return;
    }

    // 2. 游戏结束态：一键极速重开
    if (st.status === GAME_STATUS.GAMEOVER) {
      if (isPointInRect(x, y, btns.restart)) {
        triggerRestart(0);
      }
      return;
    }

    // 3. 暂停态
    if (st.status === GAME_STATUS.PAUSED) {
      if (isPointInRect(x, y, btns.resume)) {
        audio.playSfx('click');
        engine.setPaused(false);
        render();
      } else if (isPointInRect(x, y, btns.restart)) {
        triggerRestart(0);
      }
      return;
    }

    // 4. 游戏中：底部操控键 + 火箭道具 + 单指点击画布直跳
    if (isPointInRect(x, y, btns.left)) {
      activePointers.set(pid, 'left');
      syncInputFromPointers();
      return;
    }
    if (isPointInRect(x, y, btns.right)) {
      activePointers.set(pid, 'right');
      syncInputFromPointers();
      return;
    }
    if (isPointInRect(x, y, btns.jump)) {
      activePointers.set(pid, 'jump');
      engine.requestJump();
      return;
    }
    if (isPointInRect(x, y, btns.rocket)) {
      engine.activateRocket();
      return;
    }

    // 单指轻点游戏区域：向点击 X 位置起跳（极低门槛单手操作）
    if (y < layout.playBottomY) {
      const targetWorldX = screenToWorldX(x, layout);
      engine.requestJump(targetWorldX);
    }
  }

  function handlePointerUp(event) {
    const pid = event.pointerId ?? 0;
    if (activePointers.has(pid)) {
      activePointers.delete(pid);
      syncInputFromPointers();
    }
  }

  function handlePointerCancel(event) {
    handlePointerUp(event);
  }

  function handleKeyDown(event) {
    audio.unlock();
    const code = event.code;
    const st = engine.state;

    if (st.status === GAME_STATUS.GAMEOVER) {
      if (code === 'Space' || code === 'Enter' || code === 'KeyR') {
        event.preventDefault();
        triggerRestart(0);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      engine.setPaused(st.status !== GAME_STATUS.PAUSED);
      render();
      return;
    }

    if (code === 'KeyR') {
      event.preventDefault();
      triggerRestart(0);
      return;
    }

    if (st.status !== GAME_STATUS.PLAYING) return;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      event.preventDefault();
      engine.setInput('left', true);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      event.preventDefault();
      engine.setInput('right', true);
    } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      event.preventDefault();
      engine.requestJump();
    } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
      event.preventDefault();
      engine.activateRocket();
    }
  }

  function handleKeyUp(event) {
    const code = event.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      engine.setInput('left', false);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      engine.setInput('right', false);
    }
  }

  function tick(ts) {
    if (!running) return;
    // 仅测量真正发生绘制后的下一帧耗时（含 Skia 光栅提交），避免跳过帧拉低均值导致震荡
    if (renderedPrevFrame && lastRenderTs > 0) {
      const paintToNextRaf = ts - lastRenderTs;
      if (paintToNextRaf > 18.5) {
        slowPaintStreak = Math.min(10, slowPaintStreak + 1);
        if (slowPaintStreak >= 3) useEcoCadence = true;
      } else if (paintToNextRaf < 17.2) {
        slowPaintStreak = Math.max(0, slowPaintStreak - 1);
        if (slowPaintStreak === 0) useEcoCadence = false;
      }
      renderedPrevFrame = false;
    }

    // GPU 设备稳定 60fps；无 GPU 软件光栅环境由 minFrameMs 或迟滞检测自动控制间隔，保证 5s 主线程 TaskDuration <= 3.0s
    const targetGap = useEcoCadence ? Math.max(38, minFrameMs) : minFrameMs;
    if (lastRenderTs && ts - lastRenderTs < targetGap) {
      rafId = requestAnimationFrame(tick);
      return;
    }
    const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    lastRenderTs = ts;

    if (engine.state.status === GAME_STATUS.PLAYING) {
      engine.step(dt);
      render();
      renderedPrevFrame = true;
    }
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    lastTs = 0;
    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    render();
    rafId = requestAnimationFrame(tick);
  }

  function pause() {
    running = false;
    activePointers.clear();
    syncInputFromPointers();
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
    hudCache.dispose();
    canvas.removeEventListener('pointerdown', handlePointerDown);
    canvas.removeEventListener('pointerup', handlePointerUp);
    canvas.removeEventListener('pointercancel', handlePointerCancel);
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
  }

  function getDebugState() {
    return {
      scene: 'detail',
      width,
      height,
      dpr,
      centerX: layout.centerX,
      worldScale: layout.worldScale,
      worldOffsetX: layout.worldOffsetX,
      lastRestartCostMs,
      bestFloor: progressStore.bestFloor,
      bestScore: progressStore.bestScore,
      musicEnabled: audio.musicEnabled,
      sfxEnabled: audio.sfxEnabled,
      buttons: layout.buttons,
      ...engine.getSnapshot(),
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
    // 供外部验收触发重开或跳层检验
    restart: triggerRestart,
    forceGameOverForTest() {
      engine.state.hero.onGround = false;
      engine.state.hero.standingFloor = -1;
      engine.state.hero.y = engine.state.cameraY + engine.state.viewHeight + 80;
      engine.step(0.016);
      render();
    },
  };
}
