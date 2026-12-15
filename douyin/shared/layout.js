// Feed 与 Detail 共用的物理中轴居中 + safeArea / avoidAreas 避让布局函数
// 硬规：
// 1. 主视觉与按钮以画布物理中轴 W/2 居中（绝不因右侧互动栏不对称而左偏）
// 2. 所有可点击热区落于 safeArea 内、不与任何 avoidAreas 相交、且互不重叠
// 3. Feed 热区严格 >= 88x88 CSS px；Detail 主操控热区 >= 88x88 CSS px

import { WORLD_W } from './constants.js';
import { clamp } from './phases.js';

export function normalizeSafeArea(snapshot, width, height) {
  const safe = snapshot?.safeArea
    ? {
        left: clamp(snapshot.safeArea.left ?? 0, 0, width),
        top: clamp(snapshot.safeArea.top ?? 0, 0, height),
        right: clamp(snapshot.safeArea.right ?? width, 0, width),
        bottom: clamp(snapshot.safeArea.bottom ?? height, 0, height),
      }
    : { left: 0, top: 0, right: width, bottom: height };

  const avoidAreas = Array.isArray(snapshot?.avoidAreas)
    ? snapshot.avoidAreas
        .filter((r) => r && Number.isFinite(r.left) && Number.isFinite(r.top))
        .map((r) => ({
          left: clamp(r.left, 0, width),
          top: clamp(r.top, 0, height),
          right: clamp(r.right ?? r.left + (r.width || 0), 0, width),
          bottom: clamp(r.bottom ?? r.top + (r.height || 0), 0, height),
        }))
    : [];

  return { safe, avoidAreas };
}

export function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

export function isPointInRect(x, y, rect) {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export function isRectInsideSafe(rect, safe, avoidAreas) {
  if (rect.left < safe.left - 0.5 || rect.right > safe.right + 0.5) return false;
  if (rect.top < safe.top - 0.5 || rect.bottom > safe.bottom + 0.5) return false;
  for (const avoid of avoidAreas) {
    if (rectsOverlap(rect, avoid)) return false;
  }
  return true;
}

/**
 * 计算以画布物理中轴 W/2 为中心的对称可用水平边距
 */
function computeSymmetricMargins(width, height, safe, avoidAreas) {
  let topInset = Math.max(12, safe.top + 8);
  let bottomInset = Math.max(12, height - safe.bottom + 8);
  let leftEdge = Math.max(12, safe.left + 8);
  let rightEdge = Math.min(width - 12, safe.right - 8);

  for (const r of avoidAreas) {
    const rw = r.right - r.left;
    const rh = r.bottom - r.top;
    if (rw <= 0 || rh <= 0) continue;

    // 顶部避让条（如状态栏/胶囊）
    if (r.top <= height * 0.2 && r.bottom <= height * 0.25 && rw > width * 0.25) {
      topInset = Math.max(topInset, r.bottom + 8);
    }
    // 底部避让条（如抖音底部文案/操作栏）
    if (r.bottom >= height * 0.8 && r.top >= height * 0.7 && rw > width * 0.25) {
      bottomInset = Math.max(bottomInset, height - r.top + 8);
    }
    // 右侧互动栏（点赞/评论/分享）
    if (r.left >= width * 0.55 && rh > height * 0.15) {
      rightEdge = Math.min(rightEdge, r.left - 8);
    }
    // 左侧避让栏
    if (r.right <= width * 0.45 && rh > height * 0.15) {
      leftEdge = Math.max(leftEdge, r.right + 8);
    }
  }

  const centerX = width / 2;
  const maxHalfW = Math.max(110, Math.min(centerX - leftEdge, rightEdge - centerX));
  const symmetricUsableW = maxHalfW * 2;

  return {
    centerX,
    topInset,
    bottomInset,
    leftEdge,
    rightEdge,
    symmetricUsableW,
  };
}

/**
 * 计算 Feed 场景布局（居中塔楼预览 + 居中大按钮 >= 88x88）
 */
export function computeFeedLayout(width, height, safeSnapshot) {
  const { safe, avoidAreas } = normalizeSafeArea(safeSnapshot, width, height);
  const m = computeSymmetricMargins(width, height, safe, avoidAreas);

  const ctaW = Math.max(176, Math.min(236, Math.floor(m.symmetricUsableW * 0.84)));
  const ctaH = 92; // >= 88 CSS px
  let ctaTop = Math.min(height - m.bottomInset - ctaH - 12, Math.round(height * 0.73));
  ctaTop = Math.max(m.topInset + 220, ctaTop);

  const ctaRect = {
    left: Math.round(m.centerX - ctaW / 2),
    top: ctaTop,
    right: Math.round(m.centerX + ctaW / 2),
    bottom: ctaTop + ctaH,
    width: ctaW,
    height: ctaH,
  };

  // 若某个局部 avoidArea 仍与 CTA 相交，向上避让同时绝不偏移 centerX
  for (let guard = 0; guard < 8; guard++) {
    const hit = avoidAreas.find((a) => rectsOverlap(ctaRect, a));
    if (!hit) break;
    const nextTop = Math.max(m.topInset + 90, hit.top - ctaH - 10);
    ctaRect.top = Math.round(nextTop);
    ctaRect.bottom = ctaRect.top + ctaH;
  }

  return {
    width,
    height,
    centerX: m.centerX,
    safe,
    avoidAreas,
    topInset: m.topInset,
    bottomInset: m.bottomInset,
    usableW: m.symmetricUsableW,
    titleY: Math.round(m.topInset + Math.min(82, height * 0.1)),
    towerCenterX: m.centerX,
    towerBaseY: Math.round(ctaRect.top - 42),
    ctaRect,
  };
}

/**
 * 计算 Detail 场景布局（塔楼世界坐标系、右上角三像素按钮、底部大触控区与火箭道具键）
 */
export function computeDetailLayout(width, height, safeSnapshot) {
  const { safe, avoidAreas } = normalizeSafeArea(safeSnapshot, width, height);
  const m = computeSymmetricMargins(width, height, safe, avoidAreas);

  // 塔楼渲染缩放：始终以物理中轴 W/2 为中心
  const worldScale = clamp(Math.min(m.symmetricUsableW / (WORLD_W - 24), width / WORLD_W), 0.72, 1.35);
  const worldOffsetX = m.centerX - (WORLD_W * worldScale) / 2;

  // 右上角 3 个像素按钮（对齐参考图竖排：音乐 / 音效 / 主菜单）
  // 紧贴右上安全边缘（并避开顶部与右侧 avoidAreas）
  const topBtnW = 88;
  const topBtnH = 88;
  const topBtnGap = 0;
  let rightColRight = Math.min(m.rightEdge, width - 10);
  let rightColTop = Math.max(m.topInset, 14);

  // 避开右上角的胶囊/状态 avoidAreas
  for (const avoid of avoidAreas) {
    const testRect = {
      left: rightColRight - topBtnW,
      top: rightColTop,
      right: rightColRight,
      bottom: rightColTop + topBtnH * 3 + topBtnGap * 2,
    };
    if (rectsOverlap(testRect, avoid)) {
      if (avoid.bottom < height * 0.35) {
        rightColTop = Math.max(rightColTop, avoid.bottom + 8);
      } else if (avoid.left > width * 0.5) {
        rightColRight = Math.min(rightColRight, avoid.left - 8);
      }
    }
  }

  const makeTopBtn = (idx, id, label) => {
    const top = Math.round(rightColTop + idx * (topBtnH + topBtnGap));
    const left = Math.round(rightColRight - topBtnW);
    return {
      id,
      label,
      left,
      top,
      right: left + topBtnW,
      bottom: top + topBtnH,
      width: topBtnW,
      height: topBtnH,
    };
  };

  const musicBtn = makeTopBtn(0, 'music', '音乐');
  const sfxBtn = makeTopBtn(1, 'sfx', '音效');
  const menuBtn = makeTopBtn(2, 'menu', '主菜单');

  // 底部操控区：大热区（均 >= 88x88 CSS px），物理中轴对称排布且严格避开 avoidAreas
  const padH = 90;
  const padBottom = Math.round(height - m.bottomInset - 4);
  const gap = 8;
  const usableRowW = Math.floor(m.symmetricUsableW);

  let leftBtn;
  let rightBtn;
  let jumpBtn;
  let controlsTop;

  if (usableRowW >= 88 * 3 + gap * 2) {
    // 常规宽幅：底部单排三键（◄ | ► | 跳）
    const totalPadW = Math.min(352, usableRowW);
    const singleW = Math.max(88, Math.floor((totalPadW - gap * 2) / 3));
    const rowWidth = singleW * 3 + gap * 2;
    const rowLeft = Math.round(m.centerX - rowWidth / 2);
    const padTop = padBottom - padH;
    controlsTop = padTop;

    leftBtn = {
      id: 'left',
      label: '◄',
      left: rowLeft,
      top: padTop,
      right: rowLeft + singleW,
      bottom: padBottom,
      width: singleW,
      height: padH,
    };
    rightBtn = {
      id: 'right',
      label: '►',
      left: rowLeft + singleW + gap,
      top: padTop,
      right: rowLeft + singleW * 2 + gap,
      bottom: padBottom,
      width: singleW,
      height: padH,
    };
    jumpBtn = {
      id: 'jump',
      label: '跳',
      left: rowLeft + (singleW + gap) * 2,
      top: padTop,
      right: rowLeft + rowWidth,
      bottom: padBottom,
      width: singleW,
      height: padH,
    };
  } else {
    // 极端窄安全带（例如存在较宽右侧互动避让栏）：自动折为居中双排，保证全部 >=88x88 且不侵入 avoidAreas
    const pairW = Math.max(88, Math.floor((usableRowW - gap) / 2));
    const rowWidth = pairW * 2 + gap;
    const rowLeft = Math.round(m.centerX - rowWidth / 2);
    const row2Top = padBottom - padH;
    const row1Top = row2Top - gap - padH;
    controlsTop = row1Top;

    leftBtn = {
      id: 'left',
      label: '◄',
      left: rowLeft,
      top: row2Top,
      right: rowLeft + pairW,
      bottom: padBottom,
      width: pairW,
      height: padH,
    };
    rightBtn = {
      id: 'right',
      label: '►',
      left: rowLeft + pairW + gap,
      top: row2Top,
      right: rowLeft + rowWidth,
      bottom: padBottom,
      width: pairW,
      height: padH,
    };
    jumpBtn = {
      id: 'jump',
      label: '跳',
      left: rowLeft,
      top: row1Top,
      right: rowLeft + rowWidth,
      bottom: row1Top + padH,
      width: rowWidth,
      height: padH,
    };
  }

  // 底部信息条（位于操控区上方，对齐参考图左下角道具+楼层徽章、右下角黄色小人+分数）
  const hudBarBottom = controlsTop - 10;
  const hudBarH = 88;
  const hudBarTop = hudBarBottom - hudBarH;
  const hudRowLeft = leftBtn.left;
  const hudRowRight = Math.max(rightBtn.right, jumpBtn.right);

  // 火箭道具触发区（覆盖左下角道具能量条）
  const rocketBtn = {
    id: 'rocket',
    label: '火箭',
    left: Math.round(Math.max(m.leftEdge, hudRowLeft)),
    top: hudBarTop,
    right: Math.round(Math.max(m.leftEdge, hudRowLeft) + 88),
    bottom: hudBarBottom,
    width: 88,
    height: hudBarH,
  };

  // 游戏结束/暂停居中重开按钮（>= 88x88）
  const modalBtnW = Math.max(180, Math.min(228, Math.floor(m.symmetricUsableW * 0.78)));
  const modalBtnH = 90;
  const restartTop = Math.max(Math.round(height * 0.56), menuBtn.bottom + 98);
  const restartBtn = {
    id: 'restart',
    label: '再来一局',
    left: Math.round(m.centerX - modalBtnW / 2),
    top: restartTop,
    right: Math.round(m.centerX + modalBtnW / 2),
    bottom: restartTop + modalBtnH,
    width: modalBtnW,
    height: modalBtnH,
  };

  const resumeBtn = {
    id: 'resume',
    label: '继续攀爬',
    left: Math.round(m.centerX - modalBtnW / 2),
    top: restartTop - 98,
    right: Math.round(m.centerX + modalBtnW / 2),
    bottom: restartTop - 98 + modalBtnH,
    width: modalBtnW,
    height: modalBtnH,
  };

  // 有效世界视窗高度（用于相机跟随和底部掉出判定）
  // 竖屏按高度安排约三层的视野，横向物理世界仍以 W/2 为轴。
  const playBottomY = controlsTop;
  const worldViewHeight = 270;
  const verticalScale = (controlsTop - m.topInset) / worldViewHeight;

  return {
    width,
    height,
    centerX: m.centerX,
    safe,
    avoidAreas,
    topInset: m.topInset,
    bottomInset: m.bottomInset,
    usableW: m.symmetricUsableW,
    worldScale,
    worldOffsetX,
    playBottomY,
    worldViewHeight,
    verticalScale,
    hudTopLeft: {
      x: Math.round(Math.max(m.leftEdge, 14)),
      y: Math.round(rightColTop),
    },
    hudScoreRight: {
      x: Math.round(Math.min(m.rightEdge, hudRowRight)),
      y: Math.round(hudBarTop + hudBarH / 2),
    },
    buttons: {
      music: musicBtn,
      sfx: sfxBtn,
      menu: menuBtn,
      left: leftBtn,
      right: rightBtn,
      jump: jumpBtn,
      rocket: rocketBtn,
      restart: restartBtn,
      resume: resumeBtn,
    },
  };
}

export function screenToWorldX(screenX, detailLayout) {
  return (screenX - detailLayout.worldOffsetX) / detailLayout.worldScale;
}

export function worldToScreen(worldX, worldY, cameraY, detailLayout) {
  return {
    x: detailLayout.worldOffsetX + worldX * detailLayout.worldScale,
    y: detailLayout.topInset + (worldY - cameraY) * detailLayout.verticalScale,
  };
}
