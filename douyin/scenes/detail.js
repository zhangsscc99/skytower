// Detail 详情页真玩法场景（对应 openplay.json 的 detailEntry: "scenes/detail.js"）
// - 禁用画布裁剪接口，纯矩形分段与像素精灵绘制
// - 坐标严格走 pointer-coordinates.js
// - 物理中轴居中 + safeArea/avoidAreas 避让
// - 底部大触控区（左/右/跳均 >=88x88）+ 画布单指直点起跳 + 桌面键盘支持
// - 失败极速重开 <300ms（无确认弹窗）

import { pointerToCanvasUV } from '../pointer-coordinates.js';
import { createLayerCache } from '../layer-cache.js';
import { PALETTE } from '../shared/constants.js';
import { getSkyTransition } from '../shared/phases.js';
import { createGameEngine, GAME_STATUS } from '../shared/game-engine.js';
import { computeDetailLayout, isPointInRect, screenToWorldX, worldToScreen } from '../shared/layout.js';
import {
  drawSkyGradient,
  drawStars,
  drawSkyActors,
  drawBuildingBlock,
  drawHero,
  drawPixelButton,
  drawMilestoneBanner,
  drawScoreBadge,
  drawRocketHud,
  drawTopLeftHud,
  drawTutorialArrow,
} from '../shared/pixel-art.js';

const FONT_STACK = '"NotoSansSCSubset", "PingFang SC", "Microsoft YaHei", sans-serif';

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

    // 1. 满屏像素分段天空（纯 fillRect，比每帧 780x1688 离屏整屏 drawImage 快得多且更还原像素风）
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    drawSkyGradient(ctx, width, layout.playBottomY, sky);

    // 60 层起绘制闪烁像素星星
    drawStars(ctx, width, layout.playBottomY, sky, st.stars, st.time);

    // 2. 云朵、V 字大雁、小飞机、双层大客机
    drawSkyActors(ctx, { clouds: st.clouds, skyActors: st.skyActors }, sky, layout, st.time);

    // 3. 楼房块平台（仅绘制当前视野内，保证 60fps 轻开销）
    const minVisibleFloor = Math.max(0, st.maxFloor - 10);
    const maxVisibleFloor = Math.min(st.platforms.length - 1, st.maxFloor + 12);
    for (let i = minVisibleFloor; i <= maxVisibleFloor; i++) {
      const p = st.platforms[i];
      const pos = worldToScreen(p.x, p.y, st.cameraY, layout);
      if (pos.y < -100 || pos.y > layout.playBottomY + 120) continue;
      drawBuildingBlock(ctx, p, pos.x, pos.y, layout.worldScale, st.time);
    }

    // 4. 首 3 层零说明教学指向箭头
    if (st.status === GAME_STATUS.PLAYING && st.maxFloor < 3) {
      const nextPlat = st.platforms[st.maxFloor + 1];
      if (nextPlat) {
        const np = worldToScreen(nextPlat.x, nextPlat.y, st.cameraY, layout);
        drawTutorialArrow(ctx, np.x, np.y, st.time);
      }
    }

    // 5. 像素粒子与加分飘字
    for (const pt of st.particles) {
      const sp = worldToScreen(pt.x, pt.y, st.cameraY, layout);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      const sz = Math.max(2, Math.round(pt.size * layout.worldScale));
      ctx.fillRect(Math.round(sp.x - sz / 2), Math.round(sp.y - sz / 2), sz, sz);
    }
    ctx.globalAlpha = 1;

    // 6. 像素主角（红帽红披风）
    const heroPos = worldToScreen(st.hero.x, st.hero.y, st.cameraY, layout);
    drawHero(ctx, st.hero, heroPos.x, heroPos.y, layout.worldScale, st.rocketActiveTimer > 0, st.time);

    for (const ft of st.floatingTexts) {
      const sp = worldToScreen(ft.x, ft.y, st.cameraY, layout);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.font = `900 15px monospace`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#120c08';
      ctx.strokeText(ft.text, sp.x, sp.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sp.x, sp.y);
      ctx.restore();
    }

    // 7. 50层 / 60层 粗体金黄黑边大字提示
    if (st.banner) {
      const progress = 1 - st.banner.timer / st.banner.maxTimer;
      drawMilestoneBanner(ctx, st.banner.text, layout.centerX, layout.topInset + height * 0.25, progress);
    }

    // 8-12. 离屏缓存 HUD + 右上三像素按钮 + 底部大触控区（避免每帧重复光栅化 CJK 文本）
    const isPressed = (id) => {
      for (const v of activePointers.values()) {
        if (v === id) return true;
      }
      return false;
    };
    const pLeft = isPressed('left');
    const pRight = isPressed('right');
    const pJump = isPressed('jump');
    const showHint = st.status === GAME_STATUS.PLAYING && st.maxFloor < 3;
    const hudKey = `${st.maxFloor}|${progressStore.bestFloor}|${st.score}|${st.rocketCharges}|${st.rocketProgress}|${sky.phase}|${audio.musicEnabled}|${audio.sfxEnabled}|${st.status}|${pLeft}|${pRight}|${pJump}|${showHint}`;

    if (hudKey !== cachedHudKey) {
      cachedHudKey = hudKey;
      const hCtx = hudCache.ctx;
      hCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      hCtx.clearRect(0, 0, width, height);
      hCtx.imageSmoothingEnabled = false;

      // 底部操控栏暗色半透明托底
      hCtx.fillStyle = 'rgba(7, 11, 24, 0.72)';
      hCtx.fillRect(0, layout.playBottomY, width, height - layout.playBottomY);
      hCtx.fillStyle = 'rgba(255, 216, 77, 0.35)';
      hCtx.fillRect(0, layout.playBottomY, width, 2);

      // 左上角楼层计数 & 右上角 3 个像素按钮
      drawTopLeftHud(hCtx, layout.hudTopLeft, st.maxFloor, progressStore.bestFloor, sky.phase);
      drawPixelButton(hCtx, layout.buttons.music, {
        label: audio.musicEnabled ? '音乐' : '音乐关',
        bg: audio.musicEnabled ? PALETTE.btnMusicBg : PALETTE.btnOffBg,
        fontSize: 13,
      });
      drawPixelButton(hCtx, layout.buttons.sfx, {
        label: audio.sfxEnabled ? '音效' : '音效关',
        bg: audio.sfxEnabled ? PALETTE.btnSfxBg : PALETTE.btnOffBg,
        fontSize: 13,
      });
      drawPixelButton(hCtx, layout.buttons.menu, {
        label: st.status === GAME_STATUS.PAUSED ? '继续' : '主菜单',
        bg: PALETTE.btnMenuBg,
        fontSize: 13,
      });

      // 底部信息栏与火箭能量条
      drawRocketHud(hCtx, layout.buttons.rocket, st.maxFloor, st.rocketCharges, st.rocketProgress);
      drawScoreBadge(hCtx, layout.hudScoreRight.x, layout.hudScoreRight.y, st.score);

      if (showHint) {
        hCtx.save();
        hCtx.font = `700 12px ${FONT_STACK}`;
        hCtx.textAlign = 'center';
        hCtx.fillStyle = '#ffe999';
        hCtx.fillText('点上方平台 或 用下方按键向上跳跃', layout.centerX, layout.playBottomY - 10);
        hCtx.restore();
      }

      // 底部三枚大触控按键
      drawPixelButton(hCtx, layout.buttons.left, {
        label: '◄',
        subLabel: '左移',
        bg: '#2c4673',
        border: '#9ec2f5',
        pressed: pLeft,
        fontSize: 24,
      });
      drawPixelButton(hCtx, layout.buttons.right, {
        label: '►',
        subLabel: '右移',
        bg: '#2c4673',
        border: '#9ec2f5',
        pressed: pRight,
        fontSize: 24,
      });
      drawPixelButton(hCtx, layout.buttons.jump, {
        label: '跳',
        subLabel: '跳跃',
        bg: '#db860f',
        border: '#fff08a',
        pressed: pJump,
        fontSize: 24,
      });
    }
    // 仅局部恢复顶部 HUD 带与底部操控带，跳过中间 65% 透明空白区
    const topBandBottom = Math.min(layout.playBottomY, layout.buttons.menu.bottom + 8);
    hudCache.restore(ctx, { left: 0, top: 0, right: width, bottom: topBandBottom });
    hudCache.restore(ctx, { left: 0, top: Math.max(0, layout.playBottomY - 26), right: width, bottom: height });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 13. 内联画布暂停态（无弹窗）
    if (st.status === GAME_STATUS.PAUSED) {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.72)';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `900 32px ${FONT_STACK}`;
      ctx.fillStyle = '#ffe55c';
      ctx.fillText('暂停中', layout.centerX, height * 0.3);
      ctx.font = `700 15px ${FONT_STACK}`;
      ctx.fillStyle = '#d4e4fa';
      ctx.fillText(`当前第 ${st.maxFloor} 层 · 得分 ${st.score}`, layout.centerX, height * 0.355);
      ctx.restore();

      drawPixelButton(ctx, layout.buttons.resume, {
        label: '继续攀爬',
        bg: '#3aa832',
        border: '#caffba',
        fontSize: 20,
      });
      drawPixelButton(ctx, layout.buttons.restart, {
        label: '重新开始',
        bg: '#db860f',
        border: '#fff08a',
        fontSize: 20,
      });
    }

    // 14. 内联画布失败结算（零确认弹窗，一键 <300ms 极速重开）
    if (st.status === GAME_STATUS.GAMEOVER) {
      ctx.fillStyle = 'rgba(10, 6, 22, 0.78)';
      ctx.fillRect(0, 0, width, height);

      const cardW = Math.min(300, layout.usableW);
      const cardX = Math.round(layout.centerX - cardW / 2);
      const cardY = Math.round(height * 0.22);
      const cardH = Math.round(height * 0.3);

      ctx.fillStyle = '#141c33';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.strokeStyle = '#ffd84d';
      ctx.lineWidth = 3;
      ctx.strokeRect(cardX + 1.5, cardY + 1.5, cardW - 3, cardH - 3);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = `900 30px ${FONT_STACK}`;
      ctx.fillStyle = '#ff7b54';
      ctx.fillText('坠落高空', layout.centerX, cardY + 42);

      ctx.font = `900 24px ${FONT_STACK}`;
      ctx.fillStyle = '#ffe55c';
      ctx.fillText(`到达第 ${st.maxFloor} 层`, layout.centerX, cardY + 94);

      ctx.font = `700 15px ${FONT_STACK}`;
      ctx.fillStyle = '#d8e6ff';
      ctx.fillText(`本局得分 ${st.score}  ·  最高 ${progressStore.bestFloor} 层`, layout.centerX, cardY + 136);

      const phaseLabel =
        sky.phase === 'dark_purple'
          ? '已突破 60 层暗紫星空'
          : sky.phase === 'deep_blue'
            ? '已抵达 50 层深蓝高空'
            : '目标：冲上 50 层深蓝天空';
      ctx.font = `700 13px ${FONT_STACK}`;
      ctx.fillStyle = '#9cc4ff';
      ctx.fillText(phaseLabel, layout.centerX, cardY + 172);
      ctx.restore();

      drawPixelButton(ctx, layout.buttons.restart, {
        label: '再来一局',
        subLabel: '立即重开',
        bg: '#e68c0e',
        border: '#fff08a',
        fontSize: 22,
      });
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
