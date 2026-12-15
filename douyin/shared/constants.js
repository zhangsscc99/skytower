// 摩天楼跳跃核心常量与调色板（取色对齐 docs/refs/ 参考帧）

export const WORLD_W = 360;
export const WORLD_MARGIN_X = 22;

export const PHYSICS = Object.freeze({
  GRAVITY: 1550,
  JUMP_VY: -690,
  MOVE_VX: 240,
  AIR_ACCEL: 1900,
  GROUND_ACCEL: 2400,
  GROUND_FRICTION: 1850,
  AIR_DRAG: 360,
  MAX_FALL_VY: 880,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.12,
  FOOT_FORGIVENESS: 8,
  HERO_W: 24,
  HERO_H: 30,
  BLOCK_H: 42,
  ROCKET_FLOORS: 5,
  ROCKET_DURATION: 0.72,
  ROCKET_FLOORS_PER_CHARGE: 8,
  MAX_ROCKET_CHARGES: 2,
  COMBO_WINDOW_SEC: 2.2,
});

// 理论跳跃能力，用于生成器可达性断言
export const JUMP_ENVELOPE = Object.freeze({
  MAX_HEIGHT: (PHYSICS.JUMP_VY * PHYSICS.JUMP_VY) / (2 * PHYSICS.GRAVITY), // ~153.6
  APEX_TIME: Math.abs(PHYSICS.JUMP_VY) / PHYSICS.GRAVITY, // ~0.445s
});

export const PALETTE = Object.freeze({
  // 黄色楼房块 + 蓝色双格窗（对齐 frame-1s / frame-6s / frame-11s）
  blockGoldOuter: '#e3a519',
  blockGoldHi: '#ffd84d',
  blockGoldMid: '#c78510',
  blockGoldShadow: '#7d4c08',
  blockOutline: '#1c1208',
  roofSilverHi: '#e3e8ef',
  roofSilverMid: '#98a3b3',
  roofSilverDark: '#4d5666',
  winFrameDark: '#232b38',
  winFrameMid: '#3a4659',
  winGlassTop: '#5c84ad',
  winGlassMid: '#2f4d70',
  winGlassBot: '#1b2b42',
  winReflection: '#b9dcff',
  winSparkle: '#fff3a1',

  // 像素小人（红帽/红披风/蓝衣/金腰带）
  heroHat: '#e63228',
  heroHatHi: '#ff6f59',
  heroCape: '#cc1f24',
  heroSkin: '#ffd09c',
  heroShirt: '#2b6cb0',
  heroBelt: '#f5c73d',
  heroPants: '#232c40',
  heroOutline: '#1a1014',

  // 阶段大字「50层」「60层」
  milestoneFillTop: '#fff066',
  milestoneFillBot: '#f5b800',
  milestoneStroke: '#1a1204',

  // UI 按钮
  btnMusicBg: '#4768cc',
  btnSfxBg: '#5e82e0',
  btnMenuBg: '#4ec938',
  btnOffBg: '#4c5469',
  uiGold: '#ffd84d',
  uiText: '#ffffff',
});
