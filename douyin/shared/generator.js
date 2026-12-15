// 平台生成器、摇晃位置求解与数学可达性验证

import { WORLD_W, WORLD_MARGIN_X, PHYSICS, JUMP_ENVELOPE } from './constants.js';
import { getSwaySpec, clamp } from './phases.js';
import { randRange } from './rng.js';

/**
 * 计算平台在时间 t 下的瞬时位置与倾角（物理碰撞与像素渲染共用同一函数）
 */
export function evaluatePlatformPose(platform, timeSec) {
  if (!platform || platform.sway.freq === 0) {
    return {
      x: platform.baseX,
      y: platform.baseY,
      angle: 0,
      vx: 0,
      vy: 0,
    };
  }
  const omega = platform.sway.freq;
  const phase = timeSec * omega + platform.phaseOffset;
  const sinP = Math.sin(phase);
  const cosP = Math.cos(phase);
  const dx = platform.sway.ampX * sinP;
  // 悬吊摆动效果：两侧略微上抬
  const dy = -platform.sway.ampY * Math.abs(sinP) + platform.sway.ampY * 0.5;
  const angle = platform.sway.maxAngle * sinP;
  const vx = platform.sway.ampX * omega * cosP;

  return {
    x: platform.baseX + dx,
    y: platform.baseY + dy,
    angle,
    vx,
    vy: 0,
  };
}

/**
 * 计算从平台 A 跳到平台 B 的物理可达性（考虑最大跳高、空中水平行程、平台宽度与摇晃包络）
 */
export function isPlatformReachable(fromPlat, toPlat, physics = PHYSICS) {
  const dy = fromPlat.baseY - toPlat.baseY; // 正值表示向上爬升
  if (dy <= 0) return false;

  const maxH = (physics.JUMP_VY * physics.JUMP_VY) / (2 * physics.GRAVITY);
  // 扣除最坏情况下的竖直摇晃差，必须保留至少 16u 安全余量
  const worstDy = dy + (fromPlat.sway.ampY || 0) * 0.6 + (toPlat.sway.ampY || 0) * 0.6;
  if (worstDy > maxH - 16) return false;

  // 升到最高点再下落到目标高度所需空中时间
  const tApex = Math.abs(physics.JUMP_VY) / physics.GRAVITY;
  const fallDist = Math.max(0, maxH - worstDy);
  const tFall = Math.sqrt((2 * fallDist) / physics.GRAVITY);
  const airTime = tApex + tFall;

  // 允许有效水平位移（扣除加速启动 0.08s 保守估计）
  const effectiveAirTime = Math.max(0.15, airTime - 0.08);
  const maxHorizontalReach = physics.MOVE_VX * effectiveAirTime;

  // 中心距扣除两平台半宽 + 落脚宽容度，再加上最坏同向反相摇晃的可控距离
  const centerDx = Math.abs(toPlat.baseX - fromPlat.baseX);
  const edgeGap = Math.max(0, centerDx - (fromPlat.w * 0.5 + toPlat.w * 0.5 + physics.FOOT_FORGIVENESS));
  // 因为玩家可等待摇晃相位靠近，最坏需要跨越的距离不超过基准边距 + 30% 摇晃幅度
  const requiredDx = edgeGap + ((fromPlat.sway.ampX || 0) + (toPlat.sway.ampX || 0)) * 0.3;

  return requiredDx <= maxHorizontalReach;
}

function getFloorSpacing(floor, rng) {
  if (floor <= 10) return randRange(rng, 82, 92);
  if (floor < 50) return randRange(rng, 88, 100);
  if (floor < 60) return randRange(rng, 92, 104);
  return randRange(rng, 96, 106);
}

function getBlockVariant(floor, rng) {
  if (floor === 0) return { kind: 'foundation', w: 204, panes: 4 };
  if (floor === 50 || floor === 60) return { kind: 'milestone', w: 108, panes: 4 };
  if (floor <= 5) return { kind: 'double', w: 104, panes: 4 };
  if (floor <= 12) {
    return rng() < 0.65 ? { kind: 'double', w: 98, panes: 4 } : { kind: 'single', w: 78, panes: 2 };
  }
  if (floor < 50) {
    return rng() < 0.35 ? { kind: 'double', w: 92, panes: 4 } : { kind: 'single', w: 74, panes: 2 };
  }
  if (floor < 60) {
    return rng() < 0.28 ? { kind: 'double', w: 84, panes: 4 } : { kind: 'single', w: 70, panes: 2 };
  }
  return rng() < 0.22 ? { kind: 'double', w: 78, panes: 4 } : { kind: 'single', w: 66, panes: 2 };
}

/**
 * 创建初始楼层 0 平台
 */
export function createBasePlatform() {
  return {
    floor: 0,
    baseX: WORLD_W / 2,
    baseY: 0,
    w: 204,
    h: PHYSICS.BLOCK_H,
    kind: 'foundation',
    panes: 4,
    phaseOffset: 0,
    hasSparkle: false,
    sway: getSwaySpec(0),
    // 瞬时缓存
    x: WORLD_W / 2,
    y: 0,
    angle: 0,
    vx: 0,
    prevX: WORLD_W / 2,
  };
}

/**
 * 生成下一层平台，严格保证 100% 落在屏幕内且通过 isPlatformReachable 校验
 */
export function generateNextPlatform(prevPlat, rng) {
  const floor = prevPlat.floor + 1;
  const variant = getBlockVariant(floor, rng);
  const dy = Math.round(getFloorSpacing(floor, rng));
  const baseY = prevPlat.baseY - dy;

  const baseSway = getSwaySpec(floor);
  // 让 6-59 层约 65% 平台带摇晃，60+ 层 100% 平台带强摇晃（体现「大楼摇晃幅度大幅增加」）
  const activeSway =
    floor >= 60
      ? baseSway
      : floor <= 5
        ? baseSway
        : rng() < 0.72 || floor === 50
          ? baseSway
          : { ...baseSway, ampX: Number((baseSway.ampX * 0.45).toFixed(2)), maxAngle: Number((baseSway.maxAngle * 0.45).toFixed(4)) };

  const halfW = variant.w * 0.5;
  const safePad = WORLD_MARGIN_X + halfW + activeSway.ampX;
  const minX = clamp(safePad, halfW + 10, WORLD_W * 0.45);
  const maxX = clamp(WORLD_W - safePad, WORLD_W * 0.55, WORLD_W - halfW - 10);

  // 目标水平跨度：前 3 层更居中柔和，之后左右交替增强攀爬节奏
  const maxStepDx = floor <= 3 ? 64 : floor < 50 ? 112 : floor < 60 ? 106 : 94;
  const minStepDx = floor <= 3 ? 22 : 34;

  // 偏向中轴反方向避免贴边死角
  let dir = prevPlat.baseX > WORLD_W * 0.62 ? -1 : prevPlat.baseX < WORLD_W * 0.38 ? 1 : rng() < 0.5 ? -1 : 1;
  let candidateX = clamp(prevPlat.baseX + dir * randRange(rng, minStepDx, maxStepDx), minX, maxX);

  // 如果贴边导致距离过小，换另一侧
  if (Math.abs(candidateX - prevPlat.baseX) < minStepDx * 0.6) {
    dir = -dir;
    candidateX = clamp(prevPlat.baseX + dir * randRange(rng, minStepDx, maxStepDx), minX, maxX);
  }

  const plat = {
    floor,
    baseX: Math.round(candidateX),
    baseY,
    w: variant.w,
    h: PHYSICS.BLOCK_H,
    kind: variant.kind,
    panes: variant.panes,
    phaseOffset: randRange(rng, 0, Math.PI * 2),
    hasSparkle: floor === 50 || floor === 60 || rng() < 0.25,
    sway: activeSway,
    x: Math.round(candidateX),
    y: baseY,
    angle: 0,
    vx: 0,
    prevX: Math.round(candidateX),
  };

  // 硬保护：若极端情况下不可达，向 prevPlat.baseX 收缩直到满足可达性
  if (!isPlatformReachable(prevPlat, plat)) {
    plat.baseX = Math.round(clamp(prevPlat.baseX + Math.sign(plat.baseX - prevPlat.baseX) * 56, minX, maxX));
    plat.x = plat.baseX;
    plat.prevX = plat.baseX;
    // 确保竖直间距也在安全包络内
    const safeDy = Math.min(dy, Math.floor(JUMP_ENVELOPE.MAX_HEIGHT - 36));
    plat.baseY = prevPlat.baseY - safeDy;
    plat.y = plat.baseY;
  }

  return plat;
}

/**
 * 批量生成 0..maxFloor 平台序列
 */
export function generateTower(maxFloor, rng) {
  const platforms = [createBasePlatform()];
  while (platforms.length <= maxFloor) {
    platforms.push(generateNextPlatform(platforms[platforms.length - 1], rng));
  }
  return platforms;
}
