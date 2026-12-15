// 禁用画布裁剪接口，纯程序化像素风渲染器（对齐 docs/refs/ 视觉真相）

import { PALETTE, PHYSICS, WORLD_W } from './constants.js';

const FONT_STACK = '"NotoSansSCSubset", "PingFang SC", "Microsoft YaHei", sans-serif';

export function px(v) {
  return Math.round(v);
}

/**
 * 绘制像素风分段渐变天空（12 阶硬边色带，纯 fillRect 极快且完全契合像素风）
 */
export function drawSkyGradient(ctx, width, height, sky) {
  const bands = 12;
  const bandH = Math.ceil(height / bands);
  const cTop = sky.colors.top;
  const cMid = sky.colors.mid;
  const cBot = sky.colors.bot;

  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    let r;
    let g;
    let b;
    if (t <= 0.55) {
      const u = t / 0.55;
      r = Math.round(cTop[0] + (cMid[0] - cTop[0]) * u);
      g = Math.round(cTop[1] + (cMid[1] - cTop[1]) * u);
      b = Math.round(cTop[2] + (cMid[2] - cTop[2]) * u);
    } else {
      const u = (t - 0.55) / 0.45;
      r = Math.round(cMid[0] + (cBot[0] - cMid[0]) * u);
      g = Math.round(cMid[1] + (cBot[1] - cMid[1]) * u);
      b = Math.round(cMid[2] + (cBot[2] - cMid[2]) * u);
    }
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, i * bandH, width, bandH + 1);
  }
}

/**
 * 绘制 60 层起出现的闪烁像素星星
 */
export function drawStars(ctx, width, height, sky, stars, time) {
  if (!sky.features.stars || sky.features.starAlpha <= 0.01 || !Array.isArray(stars)) return;
  for (const st of stars) {
    const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
    const alpha = sky.features.starAlpha * twinkle;
    if (alpha < 0.05) continue;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = st.tint;
    const sx = px(st.u * width);
    const sy = px(st.v * height);
    ctx.fillRect(sx, sy, st.size, st.size);
  }
  ctx.globalAlpha = 1;
}

/**
 * 绘制满屏天空渐变背景 + 闪烁星星（便捷合体入口）
 */
export function drawSkyBackdrop(ctx, width, height, sky, stars, time) {
  drawSkyGradient(ctx, width, height, sky);
  drawStars(ctx, width, height, sky, stars, time);
}

/**
 * 绘制像素风白云（对齐 frame-1s.png）
 */
export function drawPixelCloud(ctx, x, y, scale = 1, alpha = 0.9) {
  const s = Math.max(1, Math.round(scale * 2));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(px(x), px(y));
  // 底部阴影层
  ctx.fillStyle = '#6f85a3';
  ctx.fillRect(-14 * s, 2 * s, 28 * s, 3 * s);
  ctx.fillRect(-11 * s, 4 * s, 22 * s, 2 * s);
  // 中部云体
  ctx.fillStyle = '#bed1e6';
  ctx.fillRect(-15 * s, 0, 30 * s, 3 * s);
  ctx.fillRect(-10 * s, -3 * s, 20 * s, 3 * s);
  // 顶部亮白
  ctx.fillStyle = '#f2f7ff';
  ctx.fillRect(-12 * s, -2 * s, 24 * s, 2 * s);
  ctx.fillRect(-7 * s, -5 * s, 14 * s, 3 * s);
  ctx.fillRect(-3 * s, -7 * s, 7 * s, 2 * s);
  ctx.restore();
}

/**
 * 绘制 V 字形飞翔大雁阵（50层深蓝天空标志元素）
 */
export function drawGeeseFlock(ctx, x, y, vx, wingPhase, scale = 1) {
  const dir = vx >= 0 ? 1 : -1;
  const s = Math.max(1.2, scale * 2);
  ctx.save();
  ctx.translate(px(x), px(y));
  const offsets = [
    { dx: 0, dy: 0 },
    { dx: -10 * dir, dy: -7 },
    { dx: -10 * dir, dy: 7 },
    { dx: -20 * dir, dy: -14 },
    { dx: -20 * dir, dy: 14 },
  ];
  for (let i = 0; i < offsets.length; i++) {
    const o = offsets[i];
    const flap = Math.sin(wingPhase + i * 0.7) > 0 ? -1 : 1;
    const bx = px(o.dx * (s * 0.55));
    const by = px(o.dy * (s * 0.55));
    // 机身
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(bx - 3, by, 6, 2);
    // 翼展（随振翅相位上下摆动）
    ctx.fillStyle = '#c9d7eb';
    ctx.fillRect(bx - 5, by + flap * 2, 3, 2);
    ctx.fillRect(bx + 2, by + flap * 2, 3, 2);
    ctx.fillStyle = '#334663';
    ctx.fillRect(bx - 6, by + flap * 3, 2, 1);
    ctx.fillRect(bx + 4, by + flap * 3, 2, 1);
  }
  ctx.restore();
}

/**
 * 绘制 50 层小飞机与白色长尾迹（对齐 frame-1s.png）
 */
export function drawSmallPlane(ctx, x, y, vx, scale = 1) {
  const dir = vx >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(px(x), px(y));

  // 长白色像素分段尾迹（零 per-frame gradient 开销，像素风更锐利）
  const trailLen = 190 * scale;
  const s1 = trailLen * 0.35;
  const s2 = trailLen * 0.35;
  const s3 = trailLen * 0.3;
  const baseX = dir > 0 ? -12 * scale : 10 * scale;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(dir > 0 ? baseX - s1 : baseX, -1.5, s1, 3);
  ctx.fillStyle = 'rgba(220,238,255,0.48)';
  ctx.fillRect(dir > 0 ? baseX - s1 - s2 : baseX + s1, -1, s2, 2.5);
  ctx.fillStyle = 'rgba(220,238,255,0.2)';
  ctx.fillRect(dir > 0 ? baseX - trailLen : baseX + s1 + s2, -0.5, s3, 1.5);

  ctx.scale(dir * scale, scale);
  // 机身轮廓与亮白主体
  ctx.fillStyle = '#9db4cc';
  ctx.fillRect(-13, 1, 25, 3);
  ctx.fillStyle = '#f5f9ff';
  ctx.fillRect(-14, -2, 26, 4);
  ctx.fillRect(11, -1, 4, 2);
  // 机翼
  ctx.fillStyle = '#e1ecf7';
  ctx.fillRect(-4, -8, 6, 6);
  ctx.fillRect(-2, 2, 7, 6);
  // 尾翼
  ctx.fillStyle = '#d3e2f5';
  ctx.fillRect(-15, -7, 5, 5);
  // 驾驶舱蓝窗
  ctx.fillStyle = '#2a4d7a';
  ctx.fillRect(9, -1, 3, 1.5);
  ctx.restore();
}

/**
 * 绘制 60 层更大型的双层波音风格大客机（对齐 frame-6s.png）
 */
export function drawJumboPlane(ctx, x, y, vx, scale = 1.25) {
  const dir = vx >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(px(x), px(y));

  // 双股宽白色像素分段尾迹（零 per-frame gradient 开销）
  const trailLen = 240 * scale;
  const s1 = trailLen * 0.38;
  const s2 = trailLen * 0.34;
  const s3 = trailLen * 0.28;
  const baseX = dir > 0 ? -18 * scale : 14 * scale;
  ctx.fillStyle = 'rgba(245,250,255,0.9)';
  ctx.fillRect(dir > 0 ? baseX - s1 : baseX, -2.5, s1, 3.5);
  ctx.fillRect(dir > 0 ? baseX - s1 * 0.8 : baseX, 2.5, s1 * 0.8, 2);
  ctx.fillStyle = 'rgba(208,226,255,0.45)';
  ctx.fillRect(dir > 0 ? baseX - s1 - s2 : baseX + s1, -2, s2, 2.5);
  ctx.fillRect(dir > 0 ? baseX - s1 * 0.8 - s2 * 0.7 : baseX + s1 * 0.8, 2.5, s2 * 0.7, 1.5);
  ctx.fillStyle = 'rgba(208,226,255,0.18)';
  ctx.fillRect(dir > 0 ? baseX - trailLen : baseX + s1 + s2, -1, s3, 1.5);

  ctx.scale(dir * scale, scale);
  // 机身底部阴影
  ctx.fillStyle = '#8b9eb8';
  ctx.fillRect(-22, 3, 44, 3);
  // 主机身（白）
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-23, -4, 46, 8);
  // 标志性双层客机前部上层客舱隆起
  ctx.fillRect(3, -8, 16, 4);
  ctx.fillRect(19, -5, 6, 7);
  ctx.fillRect(24, -2, 4, 4);
  // 蓝红涂装腰线（对齐 frame-6s.png）
  ctx.fillStyle = '#3b7be0';
  ctx.fillRect(-20, -1, 41, 2.5);
  ctx.fillStyle = '#d93a32';
  ctx.fillRect(-16, 1.5, 36, 2);
  // 驾驶舱与上层舷窗
  ctx.fillStyle = '#1f365c';
  ctx.fillRect(15, -6.5, 4, 2);
  ctx.fillRect(5, -6, 8, 1.5);
  // 宽大后掠机翼
  ctx.fillStyle = '#dbe8f7';
  ctx.fillRect(-7, -11, 10, 7);
  ctx.fillRect(-5, 4, 12, 8);
  // 高大尾翼（带蓝边）
  ctx.fillStyle = '#e8f1fc';
  ctx.fillRect(-25, -13, 8, 9);
  ctx.fillStyle = '#3b7be0';
  ctx.fillRect(-25, -13, 4, 5);
  ctx.restore();
}

/**
 * 绘制黄色粗边+蓝色双格窗「楼房块」平台（对齐 frame-1s/6s/11s/14s）
 */
export function drawBuildingBlock(ctx, plat, screenX, screenY, scale, time) {
  const w = plat.w * scale;
  const h = plat.h * scale;
  const halfW = w / 2;

  ctx.save();
  ctx.translate(screenX, screenY);

  // 60 层以上大幅摇晃块显示细微顶部吊索参考（呼应 frame-14s.png）
  if (plat.sway && plat.sway.isHighSway) {
    ctx.strokeStyle = 'rgba(200, 175, 225, 0.28)';
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.moveTo(0, -4 * scale);
    ctx.lineTo(Math.sin(plat.angle) * 24 * scale, -34 * scale);
    ctx.stroke();
  }

  ctx.rotate(plat.angle || 0);

  const b = Math.max(2, Math.round(2 * scale));
  const roofH = Math.max(5, Math.round(6 * scale));
  const wallBorder = Math.max(4, Math.round(5.5 * scale));

  // 1. 最外层像素黑描边
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(-halfW - b, -b, w + b * 2, h + b * 2);

  // 2. 金黄色砖石外框本体
  ctx.fillStyle = PALETTE.blockGoldOuter;
  ctx.fillRect(-halfW, 0, w, h);

  // 立体高光（左/上）与阴影（右/下）
  ctx.fillStyle = PALETTE.blockGoldHi;
  ctx.fillRect(-halfW, roofH, wallBorder * 0.45, h - roofH);
  ctx.fillStyle = PALETTE.blockGoldShadow;
  ctx.fillRect(halfW - wallBorder * 0.45, roofH, wallBorder * 0.45, h - roofH);
  ctx.fillRect(-halfW, h - wallBorder * 0.65, w, wallBorder * 0.65);

  // 3. 顶部银灰色金属屋檐檐口
  ctx.fillStyle = PALETTE.roofSilverHi;
  ctx.fillRect(-halfW, 0, w, Math.max(2, roofH * 0.42));
  ctx.fillStyle = PALETTE.roofSilverMid;
  ctx.fillRect(-halfW, Math.max(2, roofH * 0.42), w, Math.max(2, roofH * 0.36));
  ctx.fillStyle = PALETTE.roofSilverDark;
  ctx.fillRect(-halfW, roofH - Math.max(1.5, scale), w, Math.max(1.5, scale));

  // 顶部中央铆钉/挂钩小圆点
  const rivetR = Math.max(2.5, 3.2 * scale);
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(-rivetR - 1, -rivetR * 0.7, rivetR * 2 + 2, rivetR * 1.4 + 2);
  ctx.fillStyle = PALETTE.roofSilverHi;
  ctx.fillRect(-rivetR, -rivetR * 0.5, rivetR * 2, rivetR * 1.2);
  ctx.fillStyle = PALETTE.winSparkle;
  ctx.fillRect(-rivetR * 0.4, -rivetR * 0.25, rivetR * 0.8, rivetR * 0.6);

  // 4. 正面蓝色玻璃窗（2格或4格，纯矩形分段着色）
  const winAreaX = -halfW + wallBorder;
  const winAreaY = roofH + Math.max(3, 4 * scale);
  const winAreaW = w - wallBorder * 2;
  const winAreaH = h - winAreaY - Math.max(4, 5 * scale);

  // 窗框暗底
  ctx.fillStyle = PALETTE.winFrameDark;
  ctx.fillRect(winAreaX, winAreaY, winAreaW, winAreaH);

  const panes = plat.panes === 4 ? 4 : 2;
  const dividerW = Math.max(2, Math.round(2.5 * scale));
  const innerPad = Math.max(2, Math.round(2 * scale));
  const paneW = (winAreaW - innerPad * 2 - dividerW * (panes - 1)) / panes;
  const paneH = winAreaH - innerPad * 2;

  for (let i = 0; i < panes; i++) {
    const px0 = winAreaX + innerPad + i * (paneW + dividerW);
    const py0 = winAreaY + innerPad;

    // 蓝玻璃三段阶梯着色（纯像素层次，无 clip）
    ctx.fillStyle = PALETTE.winGlassTop;
    ctx.fillRect(px0, py0, paneW, paneH * 0.34);
    ctx.fillStyle = PALETTE.winGlassMid;
    ctx.fillRect(px0, py0 + paneH * 0.34, paneW, paneH * 0.36);
    ctx.fillStyle = PALETTE.winGlassBot;
    ctx.fillRect(px0, py0 + paneH * 0.7, paneW, paneH * 0.3);

    // 亮蓝玻璃斜反光条
    ctx.fillStyle = PALETTE.winReflection;
    ctx.fillRect(px0 + paneW * 0.14, py0 + paneH * 0.1, Math.max(2, paneW * 0.32), Math.max(2, paneH * 0.12));
    ctx.fillRect(px0 + paneW * 0.22, py0 + paneH * 0.25, Math.max(2, paneW * 0.2), Math.max(1.5, paneH * 0.08));

    // 中部横窗棂
    ctx.fillStyle = PALETTE.winFrameDark;
    ctx.fillRect(px0, py0 + paneH * 0.52, paneW, Math.max(1.5, 2 * scale));
    ctx.fillStyle = PALETTE.winFrameMid;
    ctx.fillRect(px0, py0 + paneH * 0.52 - Math.max(1, scale), paneW, Math.max(1, scale));
  }

  // 里程碑楼块金边标记（50层 / 60层）
  if (plat.floor === 50 || plat.floor === 60) {
    ctx.fillStyle = PALETTE.milestoneFillTop;
    ctx.fillRect(-halfW + 2, h - 4 * scale, w - 4, 2.5 * scale);
  }

  // 窗面金色星芒闪烁（呼应 frame-6s.png）
  if (plat.hasSparkle) {
    const blink = 0.5 + 0.5 * Math.sin(time * 4.5 + plat.floor);
    if (blink > 0.35) {
      const spX = winAreaX + winAreaW * 0.32;
      const spY = winAreaY + winAreaH * 0.38;
      const r = (2.5 + blink * 3.5) * scale;
      ctx.fillStyle = PALETTE.winSparkle;
      ctx.fillRect(spX - r, spY - scale, r * 2, scale * 2);
      ctx.fillRect(spX - scale, spY - r, scale * 2, r * 2);
    }
  }

  ctx.restore();
}

/**
 * 绘制带红帽与红披风的像素小人
 */
export function drawHero(ctx, hero, screenX, screenY, scale, rocketActive, time) {
  ctx.save();
  ctx.translate(screenX, screenY);

  const sx = (1 - hero.squash * 0.35) * (hero.facing >= 0 ? 1 : -1);
  const sy = 1 + hero.squash * 0.45;
  ctx.scale(sx * scale, sy * scale);

  const p = 2; // 像素块基准边长（世界坐标系 24x30 -> 12x15 像素网格）

  // 1. 火箭喷气背包与火焰（推进状态）
  if (rocketActive) {
    ctx.fillStyle = '#c8d4e3';
    ctx.fillRect(-7 * p, -10 * p, 3 * p, 6 * p);
    const flameH = (4 + Math.sin(time * 40) * 2) * p;
    ctx.fillStyle = '#ff5722';
    ctx.fillRect(-7 * p, -4 * p, 3 * p, flameH);
    ctx.fillStyle = '#ffe55c';
    ctx.fillRect(-6.5 * p, -4 * p, 2 * p, flameH * 0.65);
  }

  // 2. 飘动的红披风（随跳动和水平速度摆动）
  const flutter = Math.sin(hero.capePhase) * 1.8;
  ctx.fillStyle = PALETTE.heroOutline;
  ctx.fillRect(-8 * p - flutter * 0.6, -10 * p, 5 * p, 7 * p);
  ctx.fillStyle = PALETTE.heroCape;
  ctx.fillRect(-7.5 * p - flutter * 0.6, -9.5 * p, 4.5 * p, 6 * p);
  ctx.fillStyle = PALETTE.heroHatHi;
  ctx.fillRect(-7 * p - flutter * 0.4, -9 * p, 2 * p, 2 * p);

  // 3. 双腿与靴子
  const airLeg = hero.onGround ? 0 : 1.5;
  ctx.fillStyle = PALETTE.heroOutline;
  ctx.fillRect(-4 * p, -4.5 * p, 8 * p, 4.5 * p);
  ctx.fillStyle = PALETTE.heroPants;
  ctx.fillRect(-3.5 * p, -4 * p, 3 * p, (3.5 - airLeg * 0.5) * p);
  ctx.fillRect(0.5 * p, -4 * p + airLeg * 0.5 * p, 3 * p, 3.5 * p);

  // 4. 蓝衣躯干与金腰带
  ctx.fillStyle = PALETTE.heroOutline;
  ctx.fillRect(-4.5 * p, -10.5 * p, 9 * p, 6.5 * p);
  ctx.fillStyle = PALETTE.heroShirt;
  ctx.fillRect(-3.8 * p, -9.8 * p, 7.6 * p, 5.2 * p);
  ctx.fillStyle = PALETTE.heroBelt;
  ctx.fillRect(-3.8 * p, -6 * p, 7.6 * p, 1.3 * p);
  ctx.fillStyle = '#fff3a1';
  ctx.fillRect(0.5 * p, -6 * p, 1.6 * p, 1.3 * p);

  // 5. 头部与面部
  ctx.fillStyle = PALETTE.heroOutline;
  ctx.fillRect(-4.5 * p, -15 * p, 9 * p, 5.5 * p);
  ctx.fillStyle = PALETTE.heroSkin;
  ctx.fillRect(-3.5 * p, -14 * p, 7.2 * p, 4.2 * p);
  // 眼睛（朝向右侧）
  ctx.fillStyle = '#181420';
  ctx.fillRect(1.2 * p, -12.6 * p, 1.2 * p, 1.5 * p);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(1.2 * p, -12.6 * p, 0.6 * p, 0.6 * p);

  // 6. 醒目红帽与帽檐
  ctx.fillStyle = PALETTE.heroOutline;
  ctx.fillRect(-5 * p, -17.8 * p, 10.5 * p, 4.2 * p);
  ctx.fillStyle = PALETTE.heroHat;
  ctx.fillRect(-4.2 * p, -17 * p, 8.6 * p, 3 * p);
  // 向前伸出的红帽檐
  ctx.fillRect(2 * p, -15.2 * p, 4.2 * p, 1.4 * p);
  ctx.fillStyle = PALETTE.heroHatHi;
  ctx.fillRect(-3.2 * p, -16.5 * p, 4.5 * p, 1.1 * p);

  ctx.restore();
}

/**
 * 绘制像素风矩形按钮（支持高亮边/阴影边/文字）
 */
export function drawPixelButton(ctx, rect, options = {}) {
  const {
    label = '',
    subLabel = '',
    bg = PALETTE.btnMusicBg,
    border = '#ffffff',
    textColor = '#ffffff',
    pressed = false,
    fontSize = 14,
  } = options;

  const x = px(rect.left);
  const y = px(rect.top + (pressed ? 2 : 0));
  const w = px(rect.width);
  const h = px(rect.height);

  // 外黑描边
  ctx.fillStyle = '#101522';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  // 浅色边框
  ctx.fillStyle = border;
  ctx.fillRect(x, y, w, h);
  // 主背景填充
  ctx.fillStyle = bg;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  // 顶部像素高光条
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x + 2, y + 2, w - 4, Math.max(3, Math.floor(h * 0.22)));
  // 底部像素阴影条
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.fillRect(x + 2, y + h - Math.max(4, Math.floor(h * 0.16)), w - 4, Math.max(2, Math.floor(h * 0.16) - 2));

  // 文字
  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
  const centerY = subLabel ? y + h * 0.42 : y + h * 0.52;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(label, x + w / 2 + 1, centerY + 1);
  ctx.fillStyle = textColor;
  ctx.fillText(label, x + w / 2, centerY);

  if (subLabel) {
    ctx.font = `700 ${Math.max(10, fontSize - 5)}px ${FONT_STACK}`;
    ctx.fillStyle = '#ffe999';
    ctx.fillText(subLabel, x + w / 2, y + h * 0.74);
  }
  ctx.restore();
}

/**
 * 绘制粗体黑边金黄大字「50层」「60层」（对齐 frame-1s.png / frame-6s.png）
 */
export function drawMilestoneBanner(ctx, text, centerX, centerY, progress) {
  const alpha = progress > 0.85 ? (1 - progress) / 0.15 : progress < 0.1 ? progress / 0.1 : 1;
  const popScale = progress < 0.12 ? 0.78 + (progress / 0.12) * 0.28 : 1.0;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(px(centerX), px(centerY));
  ctx.scale(popScale, popScale);
  ctx.transform(1, 0, -0.14, 1, 0, 0); // 微微斜体，还原参考图动感字体

  ctx.font = `900 54px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 硬投影
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(text, 4, 5);

  // 厚黑描边
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PALETTE.milestoneStroke;
  ctx.strokeText(text, 0, 0);

  // 金黄渐变填充
  const grad = ctx.createLinearGradient(0, -28, 0, 28);
  grad.addColorStop(0, PALETTE.milestoneFillTop);
  grad.addColorStop(1, PALETTE.milestoneFillBot);
  ctx.fillStyle = grad;
  ctx.fillText(text, 0, 0);

  ctx.restore();
}

/**
 * 绘制右下角黄色像素小人图标 + 5 位得分数字（对齐 frame-1s.png / frame-11s.png）
 */
export function drawScoreBadge(ctx, rightX, centerY, score) {
  const text = String(Math.max(0, Math.floor(score))).padStart(5, '0');
  ctx.save();
  ctx.font = `900 20px monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const textW = ctx.measureText(text).width;
  const iconX = px(rightX - textW - 22);
  const iconY = px(centerY - 9);

  // 黄色像素小人图标
  ctx.fillStyle = '#181008';
  ctx.fillRect(iconX - 1, iconY - 1, 14, 19);
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(iconX + 2, iconY, 8, 6); // 头
  ctx.fillRect(iconX + 1, iconY + 7, 10, 6); // 躯干
  ctx.fillStyle = '#d99816';
  ctx.fillRect(iconX + 2, iconY + 13, 3, 4); // 左腿
  ctx.fillRect(iconX + 7, iconY + 13, 3, 4); // 右腿
  ctx.fillStyle = '#181008';
  ctx.fillRect(iconX + 4, iconY + 2, 1.5, 1.5);
  ctx.fillRect(iconX + 7, iconY + 2, 1.5, 1.5);

  // 得分数字（黑边白字）
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#101420';
  ctx.strokeText(text, rightX, centerY + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, rightX, centerY + 1);
  ctx.restore();
}

/**
 * 绘制左下角塔楼层数圆徽 + 火箭道具充能条（对齐 frame-11s.png / frame-14s.png）
 */
export function drawRocketHud(ctx, rect, floor, rocketCharges, rocketProgress) {
  const x = px(rect.left);
  const y = px(rect.top);
  const w = px(rect.width);
  const h = px(rect.height);
  const ready = rocketCharges > 0;

  ctx.save();
  // 背景底槽
  ctx.fillStyle = 'rgba(10, 16, 32, 0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = ready ? '#ffd84d' : '#586985';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  // 左侧迷你塔尖 + 层数徽章
  const badgeX = x + 6;
  const badgeY = y + 6;
  ctx.fillStyle = '#aeb9c9';
  ctx.fillRect(badgeX + 10, badgeY, 4, 5);
  ctx.fillRect(badgeX + 7, badgeY + 5, 10, 6);
  ctx.fillStyle = '#182236';
  ctx.fillRect(badgeX, badgeY + 11, 24, 19);
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(badgeX, badgeY + 11, 24, 19);

  ctx.font = `900 11px monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(floor), badgeX + 12, badgeY + 21);

  // 右侧火箭推进图标与能量条
  const barX = x + 36;
  const barY = y + 26;
  const barW = w - 44;
  const barH = 10;

  ctx.font = `800 12px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = ready ? '#ffe55c' : '#9eb0cc';
  ctx.fillText(ready ? `火箭 x${rocketCharges}` : '充能中', barX, y + 14);

  ctx.fillStyle = '#1c263b';
  ctx.fillRect(barX, barY, barW, barH);
  const fillRatio = ready ? 1 : Math.min(1, rocketProgress / PHYSICS.ROCKET_FLOORS_PER_CHARGE);
  ctx.fillStyle = ready ? '#ff8c24' : '#4fa3ff';
  ctx.fillRect(barX + 1, barY + 1, Math.max(0, (barW - 2) * fillRatio), barH - 2);
  ctx.restore();
}

/**
 * 绘制左上角紧凑楼层/最高纪录计数
 */
export function drawTopLeftHud(ctx, pos, floor, bestFloor, phase) {
  const x = px(pos.x);
  const y = px(pos.y);

  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 28, 0.72)';
  ctx.fillRect(x, y, 120, 48);
  ctx.strokeStyle = phase === 'dark_purple' ? '#b37dff' : phase === 'deep_blue' ? '#6cb2ff' : '#ffd84d';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, 118, 46);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `900 18px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd84d';
  ctx.fillText(`第 ${floor} 层`, x + 10, y + 18);

  ctx.font = `700 11px ${FONT_STACK}`;
  ctx.fillStyle = '#cdd9ed';
  ctx.fillText(`最高 ${Math.max(bestFloor, floor)} 层`, x + 10, y + 36);
  ctx.restore();
}

/**
 * 绘制教学指引箭头（首 3 层零说明即懂）
 */
export function drawTutorialArrow(ctx, targetX, targetY, time) {
  const bob = Math.sin(time * 6) * 5;
  const x = px(targetX);
  const y = px(targetY - 26 + bob);

  ctx.save();
  ctx.fillStyle = '#1a1204';
  ctx.fillRect(x - 5, y - 10, 10, 10);
  ctx.fillRect(x - 10, y - 2, 20, 4);
  ctx.fillRect(x - 6, y + 2, 12, 4);
  ctx.fillRect(x - 2, y + 6, 4, 3);

  ctx.fillStyle = '#ffe55c';
  ctx.fillRect(x - 3, y - 8, 6, 8);
  ctx.fillRect(x - 7, y, 14, 3);
  ctx.fillRect(x - 4, y + 3, 8, 3);
  ctx.restore();
}

export function drawSkyActors(ctx, actors, sky, layout, time) {
  // 云层（50 层深蓝最丰富，其余阶段适量）
  if (sky.features.clouds && Array.isArray(actors.clouds)) {
    const count = Math.max(2, Math.round(actors.clouds.length * sky.features.cloudDensity));
    for (let i = 0; i < count; i++) {
      const c = actors.clouds[i];
      const sx = (c.x / WORLD_W) * layout.width;
      const sy = layout.topInset + c.y * 0.72;
      drawPixelCloud(ctx, sx, sy, c.scale, sky.phase === 'dark_purple' ? 0.35 : 0.85);
    }
  }

  // 飞机与大雁
  if (Array.isArray(actors.skyActors)) {
    for (const a of actors.skyActors) {
      const sx = (a.x / WORLD_W) * layout.width;
      const sy = layout.topInset + a.y * 0.75;
      if (a.type === 'small_plane') {
        drawSmallPlane(ctx, sx, sy, a.vx, a.scale || 1);
      } else if (a.type === 'geese') {
        drawGeeseFlock(ctx, sx, sy, a.vx, a.wingPhase + time * 2, 1.1);
      } else if (a.type === 'jumbo_plane') {
        drawJumboPlane(ctx, sx, sy, a.vx, a.scale || 1.25);
      }
    }
  }
}
