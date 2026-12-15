/**
 * Core logical layout, physics, and palette configuration for Skytower Web.
 * Logical viewport matches the 390x844 mobile portrait benchmark.
 */
export const WORLD_W = 390;
export const WORLD_H = 844;

export const SCREEN_MARGIN = 12;

export const PLAYER_W = 26;
export const PLAYER_H = 34;

export const PHYSICS = {
  gravity: 1580,
  jumpVy: -690,
  maxHorizSpeed: 295,
  groundAccel: 1900,
  airAccel: 1450,
  groundFriction: 14,
  airDrag: 0.25,
  coyoteTime: 0.115,
  jumpBufferTime: 0.13,
  tiltSlideFactor: 85,
  // Max jump apex = 690^2 / (2 * 1580) = 150.66 px
  maxJumpHeight: (690 * 690) / (2 * 1580),
};

export const PLATFORM_H = 54;
export const GROUND_Y = 0;

export const STORAGE_KEYS = {
  bestFloor: 'skytower_best_floor',
  bestScore: 'skytower_best_score',
  musicEnabled: 'skytower_music_enabled',
  sfxEnabled: 'skytower_sfx_enabled',
};

export const JETPACK = {
  chargePerFloor: 16,
  perfectBonusCharge: 10,
  boostFloors: 3,
  boostDuration: 0.68,
};

export const PALETTE = {
  // Floor < 50: night sky gradient
  nightTop: [7, 13, 28],
  nightMid: [13, 24, 46],
  nightBot: [22, 38, 66],

  // 50 <= Floor < 60: deep royal blue sky (matches frame-1s.png)
  deepBlueTop: [6, 20, 58],
  deepBlueMid: [11, 35, 92],
  deepBlueBot: [21, 58, 128],

  // Floor >= 60: dark purple starry sky (matches frame-6s.png / frame-11s.png)
  darkPurpleTop: [26, 11, 46],
  darkPurpleMid: [42, 18, 68],
  darkPurpleBot: [60, 26, 92],

  // Yellow building block accents
  blockGoldLight: '#FFD95A',
  blockGoldMid: '#E5A11A',
  blockGoldDark: '#9A5B09',
  blockOutline: '#1A1107',
  blockRoofLight: '#E8EDF2',
  blockRoofMid: '#AEB8C2',
  blockRoofDark: '#64707D',
  windowDark: '#162330',
  windowMid: '#37556E',
  windowLight: '#7DA8C4',
  windowGlint: '#DDF1FF',

  // UI accents matching reference video
  uiYellow: '#FFD426',
  uiOrange: '#FF8C1A',
  btnMusicBg: '#E24A42',
  btnMusicBorder: '#FF9E99',
  btnSfxBg: '#4C79E6',
  btnSfxBorder: '#A3C0FF',
  btnMenuBg: '#45C443',
  btnMenuBorder: '#AEFF9E',
};
