// 天空阶段阈值、连续渐变过渡与摇晃幅度曲线（严格对齐 SPEC §1.3 & §4）

export const PHASE_IDS = Object.freeze({
  NIGHT_LOW: 'night_low',
  DEEP_BLUE: 'deep_blue',
  DARK_PURPLE: 'dark_purple',
});

// 阶段色板 RGB [r, g, b]
export const SKY_PALETTES = Object.freeze({
  night_low: {
    top: [10, 18, 38],
    mid: [20, 36, 62],
    bot: [29, 51, 82],
  },
  deep_blue: {
    top: [5, 19, 54],
    mid: [11, 38, 92],
    bot: [18, 62, 118],
  },
  dark_purple: {
    top: [34, 13, 54],
    mid: [50, 20, 68],
    bot: [66, 26, 78],
  },
});

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpRgb(c0, c1, t) {
  return [
    Math.round(lerp(c0[0], c1[0], t)),
    Math.round(lerp(c0[1], c1[1], t)),
    Math.round(lerp(c0[2], c1[2], t)),
  ];
}

export function rgbToCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/**
 * 精确阶段划分：
 * - floor < 50: night_low（基础夜空 + 少量云）
 * - 50 <= floor < 60: deep_blue（深蓝 + 白云 + V 字大雁 + 小飞机及尾迹）
 * - floor >= 60: dark_purple（深蓝渐变至暗紫 + 星星 + 双层大客机 + 摇晃大幅增强）
 */
export function getPhaseId(floor) {
  const f = Math.max(0, Number(floor) || 0);
  if (f >= 60) return PHASE_IDS.DARK_PURPLE;
  if (f >= 50) return PHASE_IDS.DEEP_BLUE;
  return PHASE_IDS.NIGHT_LOW;
}

/**
 * 连续天空渐变参数：
 * - blueMix: 在 [49.0, 51.5] 连续平滑过渡至 1（floor=49 为 0，floor=50 约 0.59）
 * - purpleMix: 在 [59.0, 64.5] 采用正弦缓出连续平滑过渡至 1（floor=59 为 0，floor=60 约 0.28，64.5+ 达 1.0）
 *   既满足「不是硬切，从深蓝逐渐过渡为暗紫」，又在 floor=60 肉眼可见进入暗紫色带。
 */
export function getSkyTransition(heightFloor) {
  const f = Math.max(0, Number(heightFloor) || 0);
  const blueT = clamp((f - 49.0) / 2.2, 0, 1);
  const blueMix = Math.sin(blueT * (Math.PI / 2));
  const purpleT = clamp((f - 59.0) / 4.0, 0, 1);
  const purpleMix = Math.sin(purpleT * (Math.PI / 2));

  const baseTop = lerpRgb(SKY_PALETTES.night_low.top, SKY_PALETTES.deep_blue.top, blueMix);
  const baseMid = lerpRgb(SKY_PALETTES.night_low.mid, SKY_PALETTES.deep_blue.mid, blueMix);
  const baseBot = lerpRgb(SKY_PALETTES.night_low.bot, SKY_PALETTES.deep_blue.bot, blueMix);

  const top = lerpRgb(baseTop, SKY_PALETTES.dark_purple.top, purpleMix);
  const mid = lerpRgb(baseMid, SKY_PALETTES.dark_purple.mid, purpleMix);
  const bot = lerpRgb(baseBot, SKY_PALETTES.dark_purple.bot, purpleMix);

  const phase = getPhaseId(Math.floor(f + 1e-6));
  const starAlpha = f < 59.5 ? 0 : clamp(0.42 + 0.58 * smoothstep(60.0, 64.5, f), 0, 1);

  return {
    floor: f,
    phase,
    blueMix,
    purpleMix,
    colors: {
      top,
      mid,
      bot,
      topCss: rgbToCss(top),
      midCss: rgbToCss(mid),
      botCss: rgbToCss(bot),
    },
    features: {
      clouds: true,
      cloudDensity: phase === PHASE_IDS.NIGHT_LOW ? 0.35 : phase === PHASE_IDS.DEEP_BLUE ? 1.0 : 0.45,
      geese: phase === PHASE_IDS.DEEP_BLUE,
      smallPlane: phase === PHASE_IDS.DEEP_BLUE,
      jumboPlane: phase === PHASE_IDS.DARK_PURPLE,
      stars: phase === PHASE_IDS.DARK_PURPLE,
      starAlpha: phase === PHASE_IDS.DARK_PURPLE ? starAlpha : 0,
    },
  };
}

/**
 * 平台摇晃与倾斜幅度曲线（60 层骤增，60->75 单调上升且有可通关上界）
 */
export function getSwaySpec(floor) {
  const f = Math.max(0, Math.floor(Number(floor) || 0));

  // 0-5 层教学保护区：稳定无摇晃
  if (f <= 5) {
    return {
      ampX: 0,
      ampY: 0,
      maxAngle: 0,
      freq: 0,
      slipFactor: 0,
      isHighSway: false,
    };
  }

  // 6-49 层：缓慢渐进
  if (f < 50) {
    const t = (f - 6) / 43;
    return {
      ampX: Number(lerp(3.0, 9.5, t).toFixed(2)),
      ampY: Number(lerp(0.6, 2.2, t).toFixed(2)),
      maxAngle: Number(lerp(0.015, 0.055, t).toFixed(4)),
      freq: Number(lerp(0.95, 1.45, t).toFixed(2)),
      slipFactor: Number(lerp(0, 16, t).toFixed(1)),
      isHighSway: false,
    };
  }

  // 50-59 层（深蓝高空）：温和增强
  if (f < 60) {
    const t = (f - 50) / 9;
    return {
      ampX: Number(lerp(11.0, 13.0, t).toFixed(2)),
      ampY: Number(lerp(2.5, 3.2, t).toFixed(2)),
      maxAngle: Number(lerp(0.06, 0.072, t).toFixed(4)),
      freq: Number(lerp(1.5, 1.7, t).toFixed(2)),
      slipFactor: Number(lerp(20, 28, t).toFixed(1)),
      isHighSway: false,
    };
  }

  // 60+ 层（暗紫星空）：摇晃骤增（ampX ~1.85x, angle ~2.43x），单调增长并有合理上界保证可通关
  const t = clamp((f - 60) / 15, 0, 1);
  return {
    ampX: Number(lerp(24.0, 32.0, t).toFixed(2)),
    ampY: Number(lerp(5.2, 7.5, t).toFixed(2)),
    maxAngle: Number(lerp(0.175, 0.24, t).toFixed(4)),
    freq: Number(lerp(2.05, 2.55, t).toFixed(2)),
    slipFactor: Number(lerp(62, 92, t).toFixed(1)),
    isHighSway: true,
  };
}
