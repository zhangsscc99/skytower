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
  HERO_H: 34,
  BLOCK_H: 66,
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

// 取样坐标见 REF-ANALYSIS-douyin，单位为世界坐标。
export const PALETTE = Object.freeze({
  gold: '#d18b13', goldHi: '#e4ab3d', goldLow: '#c48202', silver: '#d1d9cb',
  glass: '#395366', glassDark: '#1d3343', reflection: '#7b8f9f',
  hair: '#211016', skin: '#e9b97f', cheek: '#ca9a62',
  shirt: '#13aae9', shirtLow: '#107094', pants: '#070828',
  yellow: '#fadc05', music: '#cf3028', sfx: '#7285e4', menu: '#5ac331', off: '#55556a',
});
