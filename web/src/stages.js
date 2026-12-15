import { PALETTE } from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpRgb(c1, c2, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(lerp(c1[0], c2[0], k)),
    Math.round(lerp(c1[1], c2[1], k)),
    Math.round(lerp(c1[2], c2[2], k)),
  ];
}

export function rgbToCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/**
 * Continuous deep-blue transition around floor 50:
 *   <= 49.0 -> 0.0 (pure night sky)
 *   49.0..50.0 -> smooth ramp
 *   >= 50.0 -> 1.0 (full deep blue)
 */
export function getDeepBlueBlend(floorFloat) {
  return clamp((floorFloat - 49) / 1.0, 0, 1);
}

/**
 * Continuous dark-purple transition starting as the player reaches floor 60:
 *   <= 59.0 -> 0.0 (pure deep blue at floor 59)
 *   59.0..65.0 -> smooth continuous transition (no hard step jump!)
 *   At 60.0 -> ~0.351 (clearly transitioning into purple on screen)
 *   >= 64.0 -> 1.0 (full rich dark purple)
 */
export function getPurpleBlend(floorFloat) {
  const t = clamp((floorFloat - 59) / 5.0, 0, 1);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return Math.pow(t, 0.65);
}

/**
 * Continuous star density starting at floor 60:
 *   < 60 -> 0
 *   60 -> 0.45 (immediately visible stars at floor 60)
 *   60..66 -> ramps smoothly to 1.0
 */
export function getStarDensity(floorFloat) {
  if (floorFloat < 60) return 0;
  return clamp(0.45 + ((floorFloat - 60) / 6) * 0.55, 0.45, 1);
}

/**
 * Exact stage classification per SPEC §1.3 & §4:
 *   floor < 50:       'night'       (id: 0)
 *   50 <= floor < 60: 'deep_blue'   (id: 1) -> deep blue + clouds + V-geese + small plane
 *   floor >= 60:      'dark_purple' (id: 2) -> dark purple gradient + stars + jumbo Boeing + strong sway
 */
export function getSkyStage(floor) {
  const f = Math.max(0, Number(floor) || 0);
  const deepBlueBlend = getDeepBlueBlend(f);
  const purpleBlend = getPurpleBlend(f);
  const starDensity = getStarDensity(f);

  const stageId = f < 50 ? 0 : f < 60 ? 1 : 2;
  const stage = stageId === 0 ? 'night' : stageId === 1 ? 'deep_blue' : 'dark_purple';
  const label = stageId === 0 ? '夜幕低空' : stageId === 1 ? '深蓝高空' : '暗紫星空';

  // The upper sky turns purple first. The navy horizon lingers until floor 64.
  const baseTop = lerpRgb(PALETTE.nightTop, PALETTE.deepBlueTop, deepBlueBlend);
  const baseMid = lerpRgb(PALETTE.nightMid, PALETTE.deepBlueMid, deepBlueBlend);
  const baseBot = lerpRgb(PALETTE.nightBot, PALETTE.deepBlueBot, deepBlueBlend);

  const front = Math.min(1, purpleBlend * 3);
  const topRgb = lerpRgb(baseTop, PALETTE.darkPurpleTop, front);
  const midRgb = lerpRgb(baseMid, PALETTE.darkPurpleMid, Math.min(1, purpleBlend * 1.35));
  const horizon = lerpRgb(baseBot, [11, 12, 34], front);
  const botRgb = lerpRgb(horizon, PALETTE.darkPurpleBot, clamp((purpleBlend - 0.36) / 0.64, 0, 1));

  return {
    floor: f,
    stageId,
    stage,
    label,
    deepBlueBlend,
    purpleBlend,
    starDensity,
    cloudTarget: f >= 64 ? 0 : stageId === 2 ? 1 : 2,
    hasGeese: stageId === 1,
    hasSmallPlane: stageId === 1,
    hasJumboJet: stageId >= 2,
    hasStars: stageId >= 2,
    palette: {
      top: topRgb,
      mid: midRgb,
      bot: botRgb,
      topCss: rgbToCss(topRgb),
      midCss: rgbToCss(midRgb),
      botCss: rgbToCss(botRgb),
    },
  };
}

/**
 * Platform sway & tilt parameters by floor.
 * - Floors 0..3: steady onboarding platforms (0 sway).
 * - Floors 4..49: gentle sway ramping up smoothly (4 -> 18 px).
 * - Floors 50..59: moderate high-altitude sway (22 -> 28 px).
 * - Floors >= 60: sharp difficulty surge at floor 60 (52 px, ~2x floor 59!),
 *   strictly monotonically increasing from 60 -> 70+ and bounded above by 72 px
 *   so every block stays challenging yet mathematically reachable.
 */
export function getSwayParams(floor) {
  const f = Math.max(0, Math.floor(Number(floor) || 0));

  if (f <= 3) {
    return {
      ampX: 0,
      tiltAmp: 0,
      freq: 0,
      maxAmpX: 72,
      maxTiltAmp: 0.26,
    };
  }

  if (f < 50) {
    const p = clamp((f - 4) / 45, 0, 1);
    return {
      ampX: 4 + 14 * p,
      tiltAmp: 0.015 + 0.045 * p,
      freq: 0.9 + 0.5 * p,
      maxAmpX: 72,
      maxTiltAmp: 0.26,
    };
  }

  if (f < 60) {
    const p = clamp((f - 50) / 9, 0, 1);
    return {
      ampX: 22 + 6 * p,
      tiltAmp: 0.068 + 0.017 * p,
      freq: 1.5 + 0.2 * p,
      maxAmpX: 72,
      maxTiltAmp: 0.26,
    };
  }

  // Floor >= 60: dramatic jump + smooth asymptotic rise bounded strictly below maxAmpX = 72
  const k = 1 - Math.exp(-(f - 60) / 9);
  const ampX = 52 + 20 * k; // 52 at 60, ~65.4 at 70, -> 72 upper bound
  const tiltAmp = 0.175 + 0.085 * k; // 0.175 at 60, ~0.232 at 70, -> 0.26 upper bound
  const freq = 2.05 + 0.55 * k; // 2.05 at 60, ~2.42 at 70, -> 2.60 upper bound

  return {
    ampX,
    tiltAmp,
    freq,
    maxAmpX: 72,
    maxTiltAmp: 0.26,
  };
}
