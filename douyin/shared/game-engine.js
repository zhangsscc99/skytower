// 摩天楼跳跃纯逻辑状态机（零 DOM 依赖，可直接在 node --test 与浏览器中运行）

import { WORLD_W, PHYSICS } from './constants.js';
import { createRng, randRange } from './rng.js';
import { getPhaseId, getSkyTransition, getSwaySpec, clamp } from './phases.js';
import { createBasePlatform, generateNextPlatform, evaluatePlatformPose } from './generator.js';

export const GAME_STATUS = Object.freeze({
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
});

export function createGameEngine(options = {}) {
  const baseSeed = Number.isFinite(options.seed) ? options.seed : 20261215;
  const startFloor = Math.max(0, Math.min(200, Math.floor(Number(options.startFloor) || 0)));
  const viewHeight = Number(options.viewHeight) || 680;
  const onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};

  let state = null;
  let rng = createRng(baseSeed);
  let runCount = 0;

  function emit(type, payload) {
    onEvent(type, payload);
  }

  function createStars(r) {
    const stars = [];
    for (let i = 0; i < 64; i++) {
      stars.push({
        u: r(),
        v: r() * 0.72,
        size: r() < 0.75 ? 1 : 2,
        phase: r() * Math.PI * 2,
        speed: randRange(r, 1.8, 4.5),
        tint: r() < 0.25 ? '#ffe8a3' : r() < 0.5 ? '#c7e3ff' : '#ffffff',
      });
    }
    return stars;
  }

  function createClouds(r) {
    const clouds = [];
    for (let i = 0; i < 6; i++) {
      clouds.push({
        x: randRange(r, 20, WORLD_W - 20),
        y: randRange(r, 60, 340),
        scale: randRange(r, 0.75, 1.25),
        vx: randRange(r, 8, 22) * (r() < 0.5 ? 1 : -1),
      });
    }
    return clouds;
  }

  function createSkyActors(r, floor) {
    const phase = getPhaseId(floor);
    const actors = [];
    if (phase === 'deep_blue') {
      actors.push({
        type: 'small_plane',
        x: WORLD_W * 0.54,
        y: 84,
        vx: -74,
        scale: 1,
      });
      actors.push({
        type: 'geese',
        x: 74,
        y: 158,
        vx: 42,
        wingPhase: 0,
      });
    } else if (phase === 'dark_purple') {
      actors.push({
        type: 'jumbo_plane',
        x: WORLD_W * 0.42,
        y: 118,
        vx: 58,
        scale: 1.25,
      });
    }
    return actors;
  }

  function initRun(opts = {}) {
    runCount += 1;
    const floorOverride = Number.isFinite(opts.startFloor)
      ? Math.max(0, Math.min(200, Math.floor(opts.startFloor)))
      : startFloor;
    const seedOverride = Number.isFinite(opts.seed) ? opts.seed : baseSeed + (runCount - 1) * 7919;

    rng = createRng(seedOverride);

    const platforms = [createBasePlatform()];
    const pregenTop = Math.max(18, floorOverride + 18);
    while (platforms.length <= pregenTop) {
      platforms.push(generateNextPlatform(platforms[platforms.length - 1], rng));
    }

    const startPlat = platforms[floorOverride];
    const startPose = evaluatePlatformPose(startPlat, 0);
    startPlat.x = startPose.x;
    startPlat.y = startPose.y;
    startPlat.angle = startPose.angle;
    startPlat.prevX = startPose.x;

    const initialCameraY = startPlat.y - viewHeight * 0.77;
    const initBanner =
      floorOverride === 50
        ? { text: '50层', timer: 3.2, maxTimer: 3.2 }
        : floorOverride === 60
          ? { text: '60层', timer: 3.2, maxTimer: 3.2 }
          : null;

    state = {
      seed: seedOverride,
      status: GAME_STATUS.PLAYING,
      time: 0,
      viewHeight,
      floor: floorOverride,
      maxFloor: floorOverride,
      heightFloor: floorOverride,
      score: floorOverride * 10,
      combo: 0,
      lastFloorTime: -99,
      rocketCharges: 1,
      rocketProgress: 0,
      rocketActiveTimer: 0,
      rocketStartY: 0,
      rocketTargetPlat: null,
      milestone50Triggered: floorOverride >= 50,
      milestone60Triggered: floorOverride >= 60,
      banner: initBanner,
      cameraY: initialCameraY,
      targetCameraY: initialCameraY,
      platforms,
      hero: {
        x: startPlat.x,
        y: startPlat.y,
        vx: 0,
        vy: 0,
        facing: 1,
        onGround: true,
        standingFloor: floorOverride,
        coyoteTimer: PHYSICS.COYOTE_TIME,
        jumpBufferTimer: 0,
        squash: 0,
        capePhase: 0,
        tapTargetX: null,
      },
      input: {
        left: false,
        right: false,
      },
      particles: [],
      floatingTexts: [],
      stars: createStars(rng),
      clouds: createClouds(rng),
      skyActors: createSkyActors(rng, floorOverride),
      skyActorCooldown: 1.4,
      gameOverAt: 0,
    };

    emit('reset', { floor: floorOverride });
    return state;
  }

  function ensurePlatformsAhead() {
    const neededFloor = state.maxFloor + 18;
    while (state.platforms.length <= neededFloor) {
      state.platforms.push(generateNextPlatform(state.platforms[state.platforms.length - 1], rng));
    }
  }

  function spawnParticles(x, y, count, color, speedMin, speedMax) {
    for (let i = 0; i < count; i++) {
      const a = randRange(rng, -Math.PI, 0);
      const sp = randRange(rng, speedMin, speedMax);
      state.particles.push({
        x: x + randRange(rng, -8, 8),
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: randRange(rng, 2.5, 5),
        life: randRange(rng, 0.25, 0.55),
        maxLife: 0.55,
        color,
      });
    }
  }

  function addFloatingText(x, y, text, color = '#ffe55c') {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  function onReachFloor(newFloor, plat) {
    if (newFloor <= state.maxFloor) return;

    const climbed = newFloor - state.maxFloor;
    state.maxFloor = newFloor;
    state.floor = newFloor;

    // 连击加成
    if (state.time - state.lastFloorTime <= PHYSICS.COMBO_WINDOW_SEC) {
      state.combo = Math.min(10, state.combo + climbed);
    } else {
      state.combo = 1;
    }
    state.lastFloorTime = state.time;

    const baseGain = climbed * 10;
    const comboBonus = state.combo > 1 ? Math.min(state.combo, 5) * 5 : 0;
    let totalGain = baseGain + comboBonus;

    // 里程碑判定（50层 / 60层）
    if (!state.milestone50Triggered && newFloor >= 50) {
      state.milestone50Triggered = true;
      totalGain += 50;
      state.banner = { text: '50层', timer: 3.4, maxTimer: 3.4 };
      // 立刻生成高空雁阵与小飞机，确保视觉反馈及时可见
      state.skyActors.push({
        type: 'small_plane',
        x: WORLD_W + 24,
        y: 122,
        vx: -76,
        scale: 1,
      });
      state.skyActors.push({
        type: 'geese',
        x: -36,
        y: 176,
        vx: 46,
        wingPhase: 0,
      });
      emit('milestone', { floor: 50, text: '50层' });
    }

    if (!state.milestone60Triggered && newFloor >= 60) {
      state.milestone60Triggered = true;
      totalGain += 100;
      state.banner = { text: '60层', timer: 3.8, maxTimer: 3.8 };
      state.skyActors.push({
        type: 'jumbo_plane',
        x: -54,
        y: 112,
        vx: 56,
        scale: 1.25,
      });
      emit('milestone', { floor: 60, text: '60层' });
    }

    state.score += totalGain;

    // 火箭道具充能
    if (state.rocketCharges < PHYSICS.MAX_ROCKET_CHARGES) {
      state.rocketProgress += climbed;
      while (
        state.rocketProgress >= PHYSICS.ROCKET_FLOORS_PER_CHARGE &&
        state.rocketCharges < PHYSICS.MAX_ROCKET_CHARGES
      ) {
        state.rocketProgress -= PHYSICS.ROCKET_FLOORS_PER_CHARGE;
        state.rocketCharges += 1;
        emit('rocket_ready', { charges: state.rocketCharges });
      }
    }

    addFloatingText(plat.x, plat.y - 34, `+${totalGain}`, state.combo >= 3 ? '#ff9d42' : '#ffe55c');
    ensurePlatformsAhead();
    emit('floor', { floor: newFloor, score: state.score, combo: state.combo });
  }

  function executeJump(boostTapX = null) {
    const hero = state.hero;
    hero.vy = PHYSICS.JUMP_VY;
    hero.onGround = false;
    hero.standingFloor = -1;
    hero.coyoteTimer = 0;
    hero.jumpBufferTimer = 0;
    hero.squash = 0.28;

    if (Number.isFinite(boostTapX)) {
      const dx = boostTapX - hero.x;
      if (Math.abs(dx) > 6) {
        hero.facing = dx >= 0 ? 1 : -1;
        // 按目标横向差给出精准且可控的水平初速
        hero.vx = clamp(dx * 2.15, -PHYSICS.MOVE_VX, PHYSICS.MOVE_VX);
      }
      hero.tapTargetX = boostTapX;
    }

    spawnParticles(hero.x, hero.y, 6, '#ffe57f', 35, 115);
    emit('jump', { floor: state.floor });
  }

  function requestJump(tapWorldX = null) {
    if (state.status !== GAME_STATUS.PLAYING) return false;
    if (state.rocketActiveTimer > 0) return false;

    const hero = state.hero;
    if (Number.isFinite(tapWorldX)) {
      hero.tapTargetX = tapWorldX;
      const dx = tapWorldX - hero.x;
      if (Math.abs(dx) > 6) hero.facing = dx >= 0 ? 1 : -1;
    }

    if (hero.onGround || hero.coyoteTimer > 0) {
      executeJump(tapWorldX);
      return true;
    }

    hero.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
    return false;
  }

  function activateRocket() {
    if (state.status !== GAME_STATUS.PLAYING) return false;
    if (state.rocketCharges <= 0 || state.rocketActiveTimer > 0) return false;

    state.rocketCharges -= 1;
    ensurePlatformsAhead();
    const targetFloor = state.maxFloor + PHYSICS.ROCKET_FLOORS;
    while (state.platforms.length <= targetFloor + 8) {
      state.platforms.push(generateNextPlatform(state.platforms[state.platforms.length - 1], rng));
    }
    const targetPlat = state.platforms[targetFloor];
    state.rocketActiveTimer = PHYSICS.ROCKET_DURATION;
    state.rocketStartY = state.hero.y;
    state.rocketTargetPlat = targetPlat;
    state.hero.onGround = false;
    state.hero.standingFloor = -1;
    state.hero.vy = PHYSICS.JUMP_VY * 1.15;
    state.hero.tapTargetX = null;

    spawnParticles(state.hero.x, state.hero.y, 14, '#ff7b29', 60, 180);
    emit('rocket', { targetFloor });
    return true;
  }

  function setInput(key, active) {
    if (key === 'left') state.input.left = !!active;
    if (key === 'right') state.input.right = !!active;
    if (active) state.hero.tapTargetX = null;
  }

  function setPaused(paused) {
    if (state.status === GAME_STATUS.GAMEOVER) return;
    state.status = paused ? GAME_STATUS.PAUSED : GAME_STATUS.PLAYING;
    if (paused) {
      state.input.left = false;
      state.input.right = false;
    }
    emit('pause', { paused });
  }

  function updateSkyActors(dt) {
    const phase = getPhaseId(state.maxFloor);
    // 更新云层
    for (const c of state.clouds) {
      c.x += c.vx * dt;
      if (c.x < -70) c.x = WORLD_W + 70;
      if (c.x > WORLD_W + 70) c.x = -70;
    }

    // 更新飞机/大雁
    for (let i = state.skyActors.length - 1; i >= 0; i--) {
      const a = state.skyActors[i];
      a.x += a.vx * dt;
      if (a.type === 'geese') {
        a.wingPhase += dt * 7.5;
        a.y += Math.sin(a.wingPhase * 0.4) * 8 * dt;
      }
      if (a.x < -140 || a.x > WORLD_W + 140) {
        state.skyActors.splice(i, 1);
      }
    }

    // 50层/60层周期生成对应空中景观
    state.skyActorCooldown -= dt;
    if (state.skyActorCooldown <= 0) {
      if (phase === 'deep_blue') {
        const hasPlane = state.skyActors.some((a) => a.type === 'small_plane');
        const hasGeese = state.skyActors.some((a) => a.type === 'geese');
        if (!hasPlane) {
          const fromRight = rng() < 0.6;
          state.skyActors.push({
            type: 'small_plane',
            x: fromRight ? WORLD_W + 30 : -30,
            y: randRange(rng, 95, 195),
            vx: fromRight ? -randRange(rng, 68, 92) : randRange(rng, 68, 92),
            scale: 1,
          });
        } else if (!hasGeese) {
          const fromLeft = rng() < 0.6;
          state.skyActors.push({
            type: 'geese',
            x: fromLeft ? -45 : WORLD_W + 45,
            y: randRange(rng, 130, 240),
            vx: fromLeft ? randRange(rng, 36, 52) : -randRange(rng, 36, 52),
            wingPhase: 0,
          });
        }
        state.skyActorCooldown = randRange(rng, 2.4, 4.2);
      } else if (phase === 'dark_purple') {
        const hasJumbo = state.skyActors.some((a) => a.type === 'jumbo_plane');
        if (!hasJumbo) {
          const fromLeft = rng() < 0.5;
          state.skyActors.push({
            type: 'jumbo_plane',
            x: fromLeft ? -64 : WORLD_W + 64,
            y: randRange(rng, 88, 175),
            vx: fromLeft ? randRange(rng, 48, 68) : -randRange(rng, 48, 68),
            scale: 1.25,
          });
        }
        state.skyActorCooldown = randRange(rng, 3.0, 5.0);
      } else {
        state.skyActorCooldown = 2.0;
      }
    }
  }

  function step(rawDt) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (!state || state.status !== GAME_STATUS.PLAYING || dt === 0) return state;

    state.time += dt;

    // 1. 更新当前可见范围附近的平台摇晃位置
    const lowIdx = Math.max(0, state.maxFloor - 12);
    const highIdx = Math.min(state.platforms.length - 1, state.maxFloor + 16);
    for (let i = lowIdx; i <= highIdx; i++) {
      const p = state.platforms[i];
      p.prevX = p.x;
      const pose = evaluatePlatformPose(p, state.time);
      p.x = pose.x;
      p.y = pose.y;
      p.angle = pose.angle;
      p.vx = pose.vx;
    }

    const hero = state.hero;
    hero.capePhase += dt * (hero.onGround ? 5.5 : 13);
    hero.squash *= Math.max(0, 1 - dt * 11);

    // 2. 火箭推进状态
    if (state.rocketActiveTimer > 0) {
      state.rocketActiveTimer = Math.max(0, state.rocketActiveTimer - dt);
      const targetPlat = state.rocketTargetPlat;
      const targetPose = evaluatePlatformPose(targetPlat, state.time);
      const p = 1 - state.rocketActiveTimer / PHYSICS.ROCKET_DURATION;
      const ease = 1 - Math.pow(1 - p, 3);
      hero.x += (targetPose.x - hero.x) * Math.min(1, dt * 10);
      hero.y = state.rocketStartY + (targetPose.y - 26 - state.rocketStartY) * ease;
      hero.vy = -120;

      // 沿途楼层依次计入里程碑
      for (let i = state.maxFloor + 1; i <= targetPlat.floor; i++) {
        if (hero.y <= state.platforms[i].y + 12) {
          onReachFloor(i, state.platforms[i]);
        }
      }

      spawnParticles(hero.x, hero.y + 4, 2, '#ff6a1a', 30, 90);
      if (state.rocketActiveTimer <= 0) {
        hero.x = targetPose.x;
        hero.y = targetPose.y;
        hero.vx = 0;
        hero.vy = 0;
        hero.onGround = true;
        hero.standingFloor = targetPlat.floor;
        onReachFloor(targetPlat.floor, targetPlat);
        state.rocketTargetPlat = null;
      }
    } else {
      // 3. 常规水平移动与站立惯性
      let moveDir = 0;
      if (state.input.left) moveDir -= 1;
      if (state.input.right) moveDir += 1;

      if (moveDir !== 0) {
        hero.facing = moveDir;
        const accel = hero.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
        hero.vx = clamp(hero.vx + moveDir * accel * dt, -PHYSICS.MOVE_VX, PHYSICS.MOVE_VX);
      } else if (hero.tapTargetX !== null && !hero.onGround) {
        // 单指点哪跳哪：临界阻尼平滑对准目标平台中心，避免空中冲过头
        const diff = hero.tapTargetX - hero.x;
        if (Math.abs(diff) > 3) hero.facing = diff >= 0 ? 1 : -1;
        const desiredVx = clamp(diff * 5.2, -PHYSICS.MOVE_VX, PHYSICS.MOVE_VX);
        const maxDelta = PHYSICS.AIR_ACCEL * dt;
        hero.vx += clamp(desiredVx - hero.vx, -maxDelta, maxDelta);
      } else {
        const decel = hero.onGround ? PHYSICS.GROUND_FRICTION : PHYSICS.AIR_DRAG;
        if (Math.abs(hero.vx) <= decel * dt) hero.vx = 0;
        else hero.vx -= Math.sign(hero.vx) * decel * dt;
      }

      // 站立在摇晃平台上：跟随平台平移 + 60 层以上受倾角产生滑移力
      if (hero.onGround && hero.standingFloor >= 0) {
        const standPlat = state.platforms[hero.standingFloor];
        if (standPlat) {
          hero.x += standPlat.x - standPlat.prevX;
          hero.y = standPlat.y;
          // 倾斜带来的体感滑移（60+ 层明显可感知，需要玩家微调平衡或及时起跳）
          if (Math.abs(standPlat.angle) > 0.03 && standPlat.sway.slipFactor > 0) {
            hero.vx += Math.sin(standPlat.angle) * standPlat.sway.slipFactor * dt;
          }
          // 检测是否滑离平台边缘
          const halfSpan = standPlat.w * 0.5 + PHYSICS.FOOT_FORGIVENESS;
          if (Math.abs(hero.x - standPlat.x) > halfSpan) {
            hero.onGround = false;
            hero.standingFloor = -1;
            hero.coyoteTimer = PHYSICS.COYOTE_TIME;
          }
        }
      }

      // 跳跃缓冲 & 土狼时间
      if (hero.onGround) {
        hero.coyoteTimer = PHYSICS.COYOTE_TIME;
      } else {
        hero.coyoteTimer = Math.max(0, hero.coyoteTimer - dt);
      }

      if (hero.jumpBufferTimer > 0) {
        hero.jumpBufferTimer = Math.max(0, hero.jumpBufferTimer - dt);
        if (hero.onGround || hero.coyoteTimer > 0) {
          executeJump(hero.tapTargetX);
        }
      }

      // 4. 积分位置与单向平台落地碰撞
      const prevY = hero.y;
      hero.x = clamp(hero.x + hero.vx * dt, 16, WORLD_W - 16);

      if (!hero.onGround) {
        hero.vy = Math.min(PHYSICS.MAX_FALL_VY, hero.vy + PHYSICS.GRAVITY * dt);
        hero.y += hero.vy * dt;

        // 仅在下落阶段做顶面穿透判定
        if (hero.vy >= 0) {
          for (let i = highIdx; i >= lowIdx; i--) {
            const p = state.platforms[i];
            const halfSpan = p.w * 0.5 + PHYSICS.FOOT_FORGIVENESS;
            if (Math.abs(hero.x - p.x) <= halfSpan) {
              // 脚底在本帧内穿过平台顶面
              if (prevY <= p.y + 10 && hero.y >= p.y - 2) {
                hero.y = p.y;
                hero.vy = 0;
                hero.onGround = true;
                hero.standingFloor = p.floor;
                hero.squash = -0.22;
                hero.tapTargetX = null;
                spawnParticles(hero.x, p.y, 5, '#ffd84d', 25, 85);
                emit('land', { floor: p.floor });
                if (p.floor > state.maxFloor) {
                  onReachFloor(p.floor, p);
                } else {
                  state.floor = Math.max(state.floor, p.floor);
                }
                break;
              }
            }
          }
        }
      }
    }

    // 5. 平滑更新连续楼层高度（用于天空 50/60 连续渐变）
    const activePlat = state.platforms[state.maxFloor];
    const nextPlat = state.platforms[state.maxFloor + 1];
    let continuousFloor = state.maxFloor;
    if (activePlat && nextPlat && hero.y < activePlat.y) {
      const span = Math.max(1, activePlat.y - nextPlat.y);
      continuousFloor = state.maxFloor + clamp((activePlat.y - hero.y) / span, 0, 0.99);
    }
    state.heightFloor = Math.max(state.heightFloor, continuousFloor);

    // 6. 镜头跟随上升（只升不降，跌落底边触发失败）
    // 按接上的楼层跟随，起跳时保留目标上方的净空。
    const desiredCamY = activePlat.y - state.viewHeight * 0.77;
    if (desiredCamY < state.targetCameraY) {
      state.targetCameraY = desiredCamY;
    }
    state.cameraY += (state.targetCameraY - state.cameraY) * Math.min(1, dt * 7.5);

    // 7. 粒子、飘字、里程碑大字计时与天空景观
    if (state.banner) {
      state.banner.timer -= dt;
      if (state.banner.timer <= 0) state.banner = null;
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 320 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    updateSkyActors(dt);

    // 8. 失败判定：跌出画面底边
    if (hero.y > state.cameraY + state.viewHeight + 48) {
      state.status = GAME_STATUS.GAMEOVER;
      state.gameOverAt = state.time;
      state.input.left = false;
      state.input.right = false;
      emit('gameover', { floor: state.maxFloor, score: state.score });
    }

    return state;
  }

  function setViewHeight(h) {
    if (!Number.isFinite(h) || h < 200) return;
    if (state) {
      state.viewHeight = h;
      const desired = state.hero.y - h * 0.77;
      if (state.time < 0.05) {
        state.cameraY = desired;
        state.targetCameraY = desired;
      }
    }
  }

  function getSnapshot() {
    const sky = getSkyTransition(state.heightFloor);
    const sway = getSwaySpec(state.maxFloor);
    return {
      status: state.status,
      floor: state.maxFloor,
      heightFloor: Number(state.heightFloor.toFixed(2)),
      score: state.score,
      combo: state.combo,
      phase: sky.phase,
      blueMix: Number(sky.blueMix.toFixed(3)),
      purpleMix: Number(sky.purpleMix.toFixed(3)),
      skyTopCss: sky.colors.topCss,
      skyMidCss: sky.colors.midCss,
      swayAmpX: sway.ampX,
      swayMaxAngle: sway.maxAngle,
      rocketCharges: state.rocketCharges,
      rocketProgress: state.rocketProgress,
      hero: {
        x: Number(state.hero.x.toFixed(1)),
        y: Number(state.hero.y.toFixed(1)),
        vx: Number(state.hero.vx.toFixed(1)),
        vy: Number(state.hero.vy.toFixed(1)),
        onGround: state.hero.onGround,
        standingFloor: state.hero.standingFloor,
      },
      nextPlatform: state.platforms[state.maxFloor + 1]
        ? {
            floor: state.platforms[state.maxFloor + 1].floor,
            x: Number(state.platforms[state.maxFloor + 1].x.toFixed(1)),
            y: Number(state.platforms[state.maxFloor + 1].y.toFixed(1)),
            w: state.platforms[state.maxFloor + 1].w,
          }
        : null,
      skyActors: state.skyActors.map((a) => a.type),
      bannerText: state.banner ? state.banner.text : null,
    };
  }

  initRun({ startFloor, seed: baseSeed });

  return {
    get state() {
      return state;
    },
    reset: initRun,
    step,
    requestJump,
    activateRocket,
    setInput,
    setPaused,
    setViewHeight,
    getSnapshot,
  };
}
