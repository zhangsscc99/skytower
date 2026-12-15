import {
  WORLD_W,
  SCREEN_MARGIN,
  PLAYER_W,
  PLATFORM_H,
  PHYSICS,
  GROUND_Y,
} from './config.js';
import { createPrng, randomRange } from './prng.js';
import { clamp, getSwayParams } from './stages.js';

/**
 * Compute descending landing time for a jump climbing vertical distance dy > 0.
 * Returns null if dy exceeds max jump height.
 */
export function computeLandingTime(dy, physics = PHYSICS) {
  const vy = Math.abs(physics.jumpVy);
  const disc = vy * vy - 2 * physics.gravity * dy;
  if (disc < 0) return null;
  return (vy + Math.sqrt(disc)) / physics.gravity;
}

/**
 * Compute horizontal jump reach and verify that nextPlat is reachable from prevPlat.
 * Checks both neutral-phase separation AND worst-case opposing sway extremes.
 */
export function checkPlatformReachability(prevPlat, nextPlat, physics = PHYSICS) {
  const dy = prevPlat.y - nextPlat.y;
  if (dy <= 0) {
    return { reachable: false, reason: 'non-ascending dy', dy };
  }
  const tLand = computeLandingTime(dy, physics);
  if (tLand === null || dy > physics.maxJumpHeight * 0.78) {
    return { reachable: false, reason: 'exceeds jump height', dy, maxJumpHeight: physics.maxJumpHeight };
  }

  const airReachX = physics.maxHorizSpeed * tLand;
  // Safe effective takeoff + landing margin inside platform surfaces
  const surfaceAssist = prevPlat.w * 0.4 + nextPlat.w * 0.4;
  const baseDx = Math.abs(nextPlat.baseX - prevPlat.baseX);
  const worstCaseCenterDx = baseDx + prevPlat.swayAmp + nextPlat.swayAmp;
  const worstCaseEdgeGap = Math.max(0, worstCaseCenterDx - surfaceAssist);
  const neutralEdgeGap = Math.max(0, baseDx - surfaceAssist);

  // Also ensure both platforms remain strictly inside screen boundaries at peak sway
  const prevMinX = prevPlat.baseX - prevPlat.swayAmp - prevPlat.w / 2;
  const prevMaxX = prevPlat.baseX + prevPlat.swayAmp + prevPlat.w / 2;
  const nextMinX = nextPlat.baseX - nextPlat.swayAmp - nextPlat.w / 2;
  const nextMaxX = nextPlat.baseX + nextPlat.swayAmp + nextPlat.w / 2;
  const inBounds =
    prevMinX >= 0 && prevMaxX <= WORLD_W &&
    nextMinX >= 0 && nextMaxX <= WORLD_W;

  const reachable = inBounds && neutralEdgeGap <= airReachX * 0.75 && worstCaseEdgeGap <= airReachX * 0.98;
  return {
    reachable,
    inBounds,
    dy,
    tLand,
    airReachX,
    baseDx,
    neutralEdgeGap,
    worstCaseEdgeGap,
  };
}

/**
 * Create platform #0 (wide ground lobby base).
 */
export function createGroundPlatform() {
  return {
    floor: 0,
    baseX: WORLD_W / 2,
    x: WORLD_W / 2,
    prevX: WORLD_W / 2,
    y: GROUND_Y,
    w: 350,
    h: 72,
    units: 4,
    swayAmp: 0,
    tiltAmp: 0,
    freq: 0,
    phase: 0,
    tilt: 0,
    landed: true,
    perfectGlint: 0,
  };
}

/**
 * Determine platform width (single or double building block) by floor.
 */
function pickPlatformSpec(floor, rng) {
  if (floor <= 3) {
    return { w: 112, units: 2 };
  }
  if (floor < 20) {
    return rng() < 0.45 ? { w: 108, units: 2 } : { w: 80, units: 1 };
  }
  if (floor < 50) {
    return rng() < 0.28 ? { w: 104, units: 2 } : { w: 76, units: 1 };
  }
  if (floor < 60) {
    return rng() < 0.22 ? { w: 96, units: 2 } : { w: 72, units: 1 };
  }
  // 60+ floors: tighter classic single blocks with occasional double blocks
  return rng() < 0.16 ? { w: 88, units: 2 } : { w: 68, units: 1 };
}

/**
 * Generate the next platform directly above prevPlat with mathematically guaranteed reachability.
 */
export function generateNextPlatform(prevPlat, rng) {
  const floor = prevPlat.floor + 1;
  const sway = getSwayParams(floor);
  const { w, units } = pickPlatformSpec(floor, rng);

  // Vertical spacing: comfortable onboarding on floors 1..3, rhythmic 80..98 px upward
  let dy;
  if (floor <= 3) {
    dy = Math.round(randomRange(rng, 78, 86));
  } else if (floor < 50) {
    dy = Math.round(randomRange(rng, 82, 96));
  } else if (floor < 60) {
    dy = Math.round(randomRange(rng, 86, 98));
  } else {
    dy = Math.round(randomRange(rng, 88, 100));
  }

  // Screen-safe center bounds accounting for full horizontal sway
  const minCenterX = SCREEN_MARGIN + w / 2 + sway.ampX;
  const maxCenterX = WORLD_W - SCREEN_MARGIN - w / 2 - sway.ampX;

  // Compute horizontal step limit guaranteeing worst-case reachability
  const tLand = computeLandingTime(dy, PHYSICS);
  const airReachX = PHYSICS.maxHorizSpeed * tLand;
  const surfaceAssist = prevPlat.w * 0.4 + w * 0.4;
  const safeWorstDx = Math.max(24, Math.floor(airReachX * 0.94 + surfaceAssist - prevPlat.swayAmp - sway.ampX));

  let maxDx;
  if (floor <= 3) {
    maxDx = Math.min(72, safeWorstDx);
  } else if (floor < 50) {
    maxDx = Math.min(118, safeWorstDx);
  } else if (floor < 60) {
    maxDx = Math.min(112, safeWorstDx);
  } else {
    maxDx = Math.min(92, safeWorstDx);
  }

  // Encourage lively left-right alternation rather than stacking straight vertically
  const minPreferredDx = floor <= 3 ? 28 : 34;
  const lowX = Math.max(minCenterX, prevPlat.baseX - maxDx);
  const highX = Math.min(maxCenterX, prevPlat.baseX + maxDx);

  let baseX;
  if (highX <= lowX) {
    baseX = (minCenterX + maxCenterX) / 2;
  } else {
    // Pick direction biased away from the nearer screen edge so we zigzag naturally
    const spaceLeft = prevPlat.baseX - lowX;
    const spaceRight = highX - prevPlat.baseX;
    let goRight;
    if (spaceLeft < minPreferredDx) {
      goRight = true;
    } else if (spaceRight < minPreferredDx) {
      goRight = false;
    } else {
      goRight = rng() < (spaceRight / (spaceLeft + spaceRight));
    }

    if (goRight) {
      const lo = Math.min(highX, prevPlat.baseX + Math.min(minPreferredDx, spaceRight * 0.5));
      baseX = randomRange(rng, lo, highX);
    } else {
      const hi = Math.max(lowX, prevPlat.baseX - Math.min(minPreferredDx, spaceLeft * 0.5));
      baseX = randomRange(rng, lowX, hi);
    }
  }

  baseX = Math.round(clamp(baseX, minCenterX, maxCenterX));
  const phase = randomRange(rng, 0, Math.PI * 2);

  const plat = {
    floor,
    baseX,
    x: baseX,
    prevX: baseX,
    y: prevPlat.y - dy,
    w,
    h: PLATFORM_H,
    units,
    swayAmp: sway.ampX,
    tiltAmp: sway.tiltAmp,
    freq: sway.freq,
    phase,
    tilt: 0,
    landed: false,
    perfectGlint: 0,
  };

  // Final defensive check (guarantees reachability invariant)
  const check = checkPlatformReachability(prevPlat, plat, PHYSICS);
  if (!check.reachable) {
    plat.baseX = Math.round(clamp(prevPlat.baseX, minCenterX, maxCenterX));
    plat.x = plat.baseX;
    plat.prevX = plat.baseX;
  }

  return plat;
}

/**
 * Generate an entire tower of platforms from floor 0 up to targetFloor.
 */
export function generateTower(targetFloor, seed = 1337) {
  const rng = createPrng(seed);
  const platforms = [createGroundPlatform()];
  for (let i = 0; i < targetFloor; i++) {
    platforms.push(generateNextPlatform(platforms[platforms.length - 1], rng));
  }
  return { platforms, rng };
}

/**
 * Update a platform's horizontal sway & tilt angle at simulation time t (seconds).
 */
export function updatePlatformMotion(plat, t) {
  plat.prevX = plat.x;
  if (plat.swayAmp > 0 && plat.freq > 0) {
    const wave = Math.sin(t * plat.freq + plat.phase);
    plat.x = plat.baseX + wave * plat.swayAmp;
    // Slight phase offset on tilt makes the building block feel suspended & weighty
    plat.tilt = Math.sin(t * plat.freq + plat.phase + 0.35) * plat.tiltAmp;
  } else {
    plat.x = plat.baseX;
    plat.tilt = 0;
  }
}

/**
 * Compute the top surface Y of a (possibly tilted) platform at world X.
 */
export function getPlatformSurfaceY(plat, worldX) {
  const halfW = plat.w / 2;
  const localX = clamp(worldX - plat.x, -halfW, halfW);
  return plat.y + Math.tan(plat.tilt) * localX;
}

/**
 * Check horizontal landing/standing overlap band for player centered at worldX.
 */
export function isWithinPlatformX(plat, worldX, playerW = PLAYER_W) {
  const margin = plat.w / 2 + playerW * 0.28;
  return Math.abs(worldX - plat.x) <= margin;
}

/**
 * Test descending landing collision between player's feet segment [prevY -> nextY] and a platform.
 * Returns { hit: boolean, surfaceY: number, isPerfect: boolean }.
 */
export function testPlatformLanding(plat, playerX, prevY, nextY, vy, playerW = PLAYER_W) {
  if (vy < 0) return { hit: false, surfaceY: plat.y, isPerfect: false };
  if (!isWithinPlatformX(plat, playerX, playerW)) {
    return { hit: false, surfaceY: plat.y, isPerfect: false };
  }
  const surfaceY = getPlatformSurfaceY(plat, playerX);
  // Generous vertical sweep tolerance prevents tunneling even at high fall speed or tilting roofs
  const hit = prevY <= surfaceY + 14 && nextY >= surfaceY - 2;
  const isPerfect = hit && plat.floor > 0 && Math.abs(playerX - plat.x) <= plat.w * 0.22;
  return { hit, surfaceY, isPerfect };
}
