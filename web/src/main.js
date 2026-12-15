import { WORLD_W, WORLD_H } from './config.js';
import { getSkyStage } from './stages.js';
import { SkytowerGame } from './game.js';
import { createSpriteBank } from './sprites.js';
import { RetroAudio } from './audio.js';
import { SkytowerRenderer, HUD_RECTS, hitTestRect } from './renderer.js';

function parseUrlParams() {
  const params = new URLSearchParams(window.location.search);
  const floorRaw = params.get('floor');
  const seedRaw = params.get('seed');
  const startFloor = floorRaw !== null ? Math.max(0, parseInt(floorRaw, 10) || 0) : 0;
  const seed = seedRaw !== null && Number.isFinite(parseInt(seedRaw, 10))
    ? parseInt(seedRaw, 10)
    : undefined;
  return { startFloor, seed };
}

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const { startFloor, seed } = parseUrlParams();

  const audio = new RetroAudio();
  const sprites = createSpriteBank();

  const game = new SkytowerGame({
    storage: window.localStorage,
    startFloor,
    seed,
    onEvent(event, payload) {
      audio.handleEvent(event, payload);
    },
  });

  audio.setConfig({
    musicEnabled: game.musicEnabled,
    sfxEnabled: game.sfxEnabled,
    stageId: getSkyStage(game.floor).stageId,
  });

  const renderer = new SkytowerRenderer(ctx, sprites);

  // Pixel-art native 390x844 backing buffer (image-rendering: pixelated scales crisply on HiDPI
  // while cutting fill-rate cost 4x on mobile & software rasterizers)
  function syncCanvasSize() {
    if (canvas.width !== WORLD_W || canvas.height !== WORLD_H) {
      canvas.width = WORLD_W;
      canvas.height = WORLD_H;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  syncCanvasSize();
  window.addEventListener('resize', syncCanvasSize);

  // Convert client pointer coordinates to logical 390x844 game space
  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * WORLD_W;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * WORLD_H;
    return { x, y };
  }

  let activePointerId = null;

  function handlePointerDown(e) {
    e.preventDefault();
    audio.unlock();
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);

    // Top-right 3 pixel buttons always work
    if (hitTestRect(HUD_RECTS.btnMusic, x, y)) {
      game.toggleMusic();
      return;
    }
    if (hitTestRect(HUD_RECTS.btnSfx, x, y)) {
      game.toggleSfx();
      return;
    }
    if (hitTestRect(HUD_RECTS.btnMenu, x, y)) {
      game.togglePause();
      return;
    }

    // Pause overlay buttons
    if (game.mode === 'paused') {
      if (hitTestRect(HUD_RECTS.btnResume, x, y)) {
        game.togglePause();
      } else if (hitTestRect(HUD_RECTS.btnMenuBoost, x, y) && game.jetpackEnergy >= 100) {
        game.togglePause();
        game.activateJetpack();
      } else if (hitTestRect(HUD_RECTS.btnMenuRestart, x, y)) {
        game.reset({ startFloor: 0 });
      }
      return;
    }

    // Game Over overlay -> instant zero-confirm restart on button or anywhere in card
    if (game.mode === 'gameover') {
      game.reset({ startFloor: 0 });
      renderer.render(game);
      return;
    }

    // Bottom-left jetpack button
    if (hitTestRect(HUD_RECTS.btnJetpack, x, y)) {
      if (game.activateJetpack()) return;
    }

    // Main gameplay area: tap aims jump toward tapped X, and holding drags air-steering
    activePointerId = e.pointerId;
    game.pointerSteerX = x;
    game.requestJump(x);
  }

  function handlePointerMove(e) {
    if (activePointerId === null || e.pointerId !== activePointerId) return;
    e.preventDefault();
    const { x } = toLogicalCoords(e.clientX, e.clientY);
    game.pointerSteerX = x;
  }

  function handlePointerUp(e) {
    if (activePointerId !== null && e.pointerId === activePointerId) {
      activePointerId = null;
      game.pointerSteerX = null;
    }
  }

  canvas.addEventListener('pointerdown', handlePointerDown);
  window.addEventListener('pointermove', handlePointerMove, { passive: false });
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  // Keyboard controls for desktop players
  window.addEventListener('keydown', (e) => {
    audio.unlock();
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      game.keys.left = true;
      e.preventDefault();
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      game.keys.right = true;
      e.preventDefault();
    } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      if (game.mode === 'gameover') {
        game.reset({ startFloor: 0 });
        renderer.render(game);
      } else {
        game.requestJump(null);
      }
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
      e.preventDefault();
      game.activateJetpack();
    } else if (code === 'KeyR' && game.mode === 'gameover') {
      e.preventDefault();
      game.reset({ startFloor: 0 });
      renderer.render(game);
    } else if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      game.togglePause();
    } else if (code === 'KeyM') {
      game.toggleMusic();
    }
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      game.keys.left = false;
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      game.keys.right = false;
    }
  });

  // Expose strictly read-only inspection API for diagnostics & Playwright E2E verification
  window.__SKYTOWER__ = Object.freeze({
    getState: () => game.getSnapshot(),
    getHudRects: () => HUD_RECTS,
  });

  // Render first frame synchronously so there is zero white flash
  renderer.render(game);

  let lastTs = performance.now();
  let lastStageId = getSkyStage(game.floor).stageId;

  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    game.step(dt);

    const curStageId = getSkyStage(game.floor).stageId;
    if (curStageId !== lastStageId) {
      lastStageId = curStageId;
      audio.setConfig({ stageId: curStageId });
    }

    renderer.render(game);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
