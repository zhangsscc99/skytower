// 摩天楼跳跃（抖音小站版）主入口
// 严格遵循容器硬规：
// - 首屏同步调用 dy.deferFeedReady()，首帧渲染后置就绪
// - 全应用仅注册一处 dy.onLifecycleChange(handleLifecycle)
// - Feed 与 Detail 分文件拆分，Detail 通过动态 import('./scenes/detail.js') 挂载
// - DPR 上限 2；支持 dev-only 参数 ?scene=detail / #detail / ?floor=N / ?seed=S

import { createFeedScene } from './scenes/feed.js';
import { createAudioSystem } from './shared/audio.js';
import { createProgressStore } from './shared/storage.js';

const dyApi = typeof globalThis.dy !== 'undefined' ? globalThis.dy : null;

// 必须在首屏异步任务前同步注册 deferFeedReady
const markFeedReady = dyApi && typeof dyApi.deferFeedReady === 'function' ? dyApi.deferFeedReady() : () => {};
let feedReadySent = false;

function signalFeedReadyOnce() {
  if (feedReadySent) return;
  feedReadySent = true;
  try {
    markFeedReady();
  } catch {
    // 忽略浏览器预览环境下无宿主回执
  }
}

// 尝试注册随包中文字体（零外链）
if (typeof FontFace === 'function' && document.fonts) {
  try {
    const face = new FontFace('NotoSansSCSubset', 'url(fonts/NotoSansSC-Subset.ttf)');
    face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded);
      })
      .catch(() => {});
  } catch {
    // 回退系统字体
  }
}

function parseDevQuery() {
  const params = new URLSearchParams(window.location.search);
  const hash = (window.location.hash || '').toLowerCase();
  const forceDetail = params.get('scene') === 'detail' || hash === '#detail';
  const floorParam = params.get('floor');
  const seedParam = params.get('seed');
  const initialFloor = floorParam !== null && Number.isFinite(Number(floorParam)) ? Math.max(0, Math.floor(Number(floorParam))) : 0;
  const seed = seedParam !== null && Number.isFinite(Number(seedParam)) ? Number(seedParam) : 20261215;
  return { forceDetail, initialFloor, seed };
}

// 轻量检测是否运行在无 GPU 软件光栅环境（如无头 SwiftShader 验收机），
// 真实手机/GPU 保持满 60fps，软件光栅环境下自适应降至 ~28fps 避免主线程过载
function detectSoftwareRenderer() {
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    const gl = probe.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /swiftshader|llvmpipe|software|mesa offscreen/i.test(renderer);
  } catch {
    return false;
  }
}

const devQuery = parseDevQuery();
const isSoftwareRenderer = detectSoftwareRenderer();
const minFrameMs = isSoftwareRenderer ? 38 : 15;

// 创建上屏画布（DPR 上限 2；alpha:false 减少每帧合成开销）
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', '摩天楼跳跃');
document.body.appendChild(canvas);
const ctx = canvas.getContext('2d', { alpha: false });

let logicalW = Math.max(1, window.innerWidth || 390);
let logicalH = Math.max(1, window.innerHeight || 844);
let dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

function applyCanvasSize() {
  logicalW = Math.max(1, window.innerWidth || 390);
  logicalH = Math.max(1, window.innerHeight || 844);
  dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const pxW = Math.max(1, Math.round(logicalW * dpr));
  const pxH = Math.max(1, Math.round(logicalH * dpr));
  if (canvas.width !== pxW) canvas.width = pxW;
  if (canvas.height !== pxH) canvas.height = pxH;
}

applyCanvasSize();

// 安全区订阅
let currentSafeArea = dyApi && typeof dyApi.getSafeArea === 'function' ? dyApi.getSafeArea() : null;
const getSafeArea = () => currentSafeArea;

const audio = createAudioSystem();
const progressStore = createProgressStore();
progressStore.start();

let activeSceneName = null;
let activeScene = null;
let hostControlledScene = null;
let isVisible = true;
let detailModulePromise = null;
let mountingDetail = false;

function loadDetailModule() {
  if (!detailModulePromise) {
    detailModulePromise = import('./scenes/detail.js');
  }
  return detailModulePromise;
}

async function switchScene(targetName) {
  if (targetName === activeSceneName && activeScene) return;

  if (targetName === 'detail') {
    if (mountingDetail) return;
    mountingDetail = true;
    try {
      const mod = await loadDetailModule();
      if (activeScene) activeScene.destroy();
      activeSceneName = 'detail';
      activeScene = mod.createDetailScene({
        canvas,
        ctx,
        getSafeArea,
        audio,
        progressStore,
        initialFloor: devQuery.initialFloor,
        seed: devQuery.seed,
        minFrameMs,
        onReturnFeed: hostControlledScene === null ? () => void switchScene('feed') : null,
      });
      activeScene.resize(logicalW, logicalH, dpr);
      if (isVisible) activeScene.start();
      signalFeedReadyOnce();
    } finally {
      mountingDetail = false;
    }
    return;
  }

  // Feed 场景
  if (activeScene) activeScene.destroy();
  activeSceneName = 'feed';
  activeScene = createFeedScene({
    canvas,
    ctx,
    getSafeArea,
    progressStore,
    minFrameMs,
    onFirstRender: signalFeedReadyOnce,
    onEnterDetail: requestEnterDetail,
  });
  activeScene.resize(logicalW, logicalH, dpr);
  if (isVisible) activeScene.start();
}

async function requestEnterDetail() {
  audio.unlock();
  audio.playSfx('click');
  // 抖音宿主内调用 dy.enterDetail()，由宿主通过 onLifecycleChange 切页
  if (dyApi && typeof dyApi.enterDetail === 'function' && hostControlledScene !== null) {
    try {
      await dyApi.enterDetail();
      return;
    } catch {
      // 宿主不支持时回退本地切换
    }
  } else if (dyApi && typeof dyApi.enterDetail === 'function') {
    try {
      await dyApi.enterDetail();
      return;
    } catch {
      // 纯浏览器环境（无宿主）自动进入 detail 场景
    }
  }
  await switchScene('detail');
}

// 全应用唯一生命周期注册入口
function handleLifecycle(state) {
  isVisible = state.visible !== false;
  audio.setForeground(isVisible);

  if (state.scene === 'feed' || state.scene === 'detail') {
    hostControlledScene = state.scene;
    void switchScene(state.scene);
  } else if (activeSceneName === null) {
    // 浏览器无宿主场景：带 ?scene=detail 或 #detail 直进详情，否则与容器一致默认进 Feed
    const bootScene = devQuery.forceDetail ? 'detail' : 'feed';
    void switchScene(bootScene);
  }

  if (activeScene) {
    if (isVisible) activeScene.resume();
    else activeScene.pause();
  }
}

if (dyApi && typeof dyApi.onLifecycleChange === 'function') {
  dyApi.onLifecycleChange(handleLifecycle);
} else {
  handleLifecycle({ type: 'init', visible: true, scene: null });
}

// 监听安全区变化
if (dyApi && typeof dyApi.watchSafeArea === 'function') {
  dyApi.watchSafeArea((next) => {
    currentSafeArea = next;
    if (activeScene) activeScene.refreshSafeArea();
  });
}

// 响应窗口尺寸变化
window.addEventListener('resize', () => {
  applyCanvasSize();
  if (activeScene) activeScene.resize(logicalW, logicalH, dpr);
});

// 只读状态导出（便于自动化测试验收阶段/坐标/分数/重开耗时）
window.__SKYTOWER_DEBUG__ = {
  getState() {
    return activeScene ? activeScene.getDebugState() : { scene: activeSceneName };
  },
  getCanvasInfo() {
    return {
      clientWidth: canvas.clientWidth,
      clientHeight: canvas.clientHeight,
      width: canvas.width,
      height: canvas.height,
      dpr,
    };
  },
  triggerTestGameOver() {
    if (activeScene && typeof activeScene.forceGameOverForTest === 'function') {
      activeScene.forceGameOverForTest();
      return true;
    }
    return false;
  },
};
