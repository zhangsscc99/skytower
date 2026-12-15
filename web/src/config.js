/**
 * Core logical layout, physics, and palette configuration for Skytower Web.
 * Logical viewport matches the 390x844 mobile portrait benchmark.
 */
export const WORLD_W = 390;
export const WORLD_H = 844;

export const SCREEN_MARGIN = 12;

export const PLAYER_W = 26;
export const PLAYER_H = 50;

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

export const PLATFORM_H = 100;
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
  nightTop: [4, 6, 14],
  nightMid: [5, 9, 16],
  nightBot: [15, 32, 54],
  deepBlueTop: [17, 15, 41],
  deepBlueMid: [3, 12, 35],
  deepBlueBot: [15, 32, 54],
  darkPurpleTop: [40, 18, 53],
  darkPurpleMid: [40, 18, 51],
  darkPurpleBot: [40, 18, 53],
  uiYellow: '#FADC06',
};
