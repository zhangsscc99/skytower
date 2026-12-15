import {
  WORLD_W,
  WORLD_H,
  PLAYER_W,
  PLAYER_H,
  PHYSICS,
  STORAGE_KEYS,
  JETPACK,
} from './config.js';
import { clamp, getSkyStage, getSwayParams } from './stages.js';
import {
  generateTower,
  generateNextPlatform,
  updatePlatformMotion,
  getPlatformSurfaceY,
  isWithinPlatformX,
  testPlatformLanding,
} from './generator.js';
import { createPrng } from './prng.js';

/**
 * Safe storage wrapper supporting browser localStorage or in-memory fallback for Node tests.
 */
export function createStorageAdapter(rawStorage) {
  const mem = new Map();
  const store = rawStorage && typeof rawStorage.getItem === 'function'
    ? rawStorage
    : {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
      };

  return {
    getInt(key, fallback = 0) {
      try {
        const raw = store.getItem(key);
        if (raw === null || raw === undefined) return fallback;
        const n = parseInt(raw, 10);
        return Number.isFinite(n) ? n : fallback;
      } catch {
        return fallback;
      }
    },
    setInt(key, val) {
      try {
        store.setItem(key, String(Math.floor(val)));
      } catch {
        // Ignore storage quota / private mode failures
      }
    },
    getBool(key, fallback = true) {
      try {
        const raw = store.getItem(key);
        if (raw === null || raw === undefined) return fallback;
        return raw !== '0' && raw !== 'false';
      } catch {
        return fallback;
      }
    },
    setBool(key, val) {
      try {
        store.setItem(key, val ? '1' : '0');
      } catch {
        // Ignore
      }
    },
  };
}

/**
 * Pure headless Skytower game engine.
 * Can run identically in browser RAF loop or deterministic Node unit tests.
 */
export class SkytowerGame {
  constructor(options = {}) {
    this.storage = createStorageAdapter(options.storage);
    this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};

    this.musicEnabled = this.storage.getBool(STORAGE_KEYS.musicEnabled, true);
    this.sfxEnabled = this.storage.getBool(STORAGE_KEYS.sfxEnabled, true);
    this.bestFloor = this.storage.getInt(STORAGE_KEYS.bestFloor, 0);
    this.bestScore = this.storage.getInt(STORAGE_KEYS.bestScore, 0);

    this.baseSeed = options.seed ?? 20261215;
    this.runCount = 0;

    // Input state
    this.keys = { left: false, right: false };
    this.pointerSteerX = null;

    this.reset({
      startFloor: options.startFloor ?? 0,
      seed: this.baseSeed,
      mode: options.startMode ?? (options.startFloor > 0 ? 'playing' : 'playing'),
    });
  }

  /**
   * Synchronous zero-delay reset (<1ms).
   */
  reset({ startFloor = 0, seed = null, mode = 'playing' } = {}) {
    this.runCount += 1;
    const clampedStart = Math.max(0, Math.floor(Number(startFloor) || 0));
    this.startFloor = clampedStart;
    this.seed = seed !== null ? seed : ((this.baseSeed + this.runCount * 7919) >>> 0);

    this.mode = mode; // 'playing' | 'paused' | 'gameover'
    this.time = 0;
    this.deathTime = 0;

    // Build initial tower with generous headroom above startFloor
    const initialHeight = clampedStart + 28;
    const { platforms, rng } = generateTower(initialHeight, this.seed);
    this.platforms = platforms;
    this.rng = rng;

    // Update platform positions at t = 0
    for (const p of this.platforms) {
      updatePlatformMotion(p, 0);
      if (p.floor <= clampedStart) p.landed = true;
    }

    const startPlat = this.platforms[clampedStart];
    this.floor = clampedStart;
    this.currentFloor = clampedStart;
    this.score = clampedStart > 0 ? clampedStart * 15 : 0;
    this.combo = 1;
    this.perfectStreak = 0;

    this.jetpackEnergy = clampedStart >= 50 ? 100 : 35;
    this.jetpackTimer = 0;
    this.jetpackTargetFloor = null;
    this.jetpackStartY = 0;
    this.jetpackEndY = 0;

    this.player = {
      x: startPlat.x,
      y: getPlatformSurfaceY(startPlat, startPlat.x),
      vx: 0,
      vy: 0,
      w: PLAYER_W,
      h: PLAYER_H,
      facing: 1,
      grounded: true,
      standingFloor: clampedStart,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      bufferedTargetX: null,
      squash: 1, // <1 squash on land, >1 stretch on jump
      animPhase: 0,
      jetpacking: false,
      dead: false,
    };

    // Frame camera cleanly: place player at ~72% down screen
    this.cameraY = startPlat.y - WORLD_H * 0.72;
    this.highestCameraY = this.cameraY;

    // Visual altitude smoothly tracks floor for continuous sky gradients
    this.visualFloor = clampedStart;

    // Milestone banner (50层 / 60层 / 70层...)
    this.banner = null;
    if (clampedStart === 50 || clampedStart === 60 || (clampedStart >= 70 && clampedStart % 10 === 0)) {
      this.triggerMilestoneBanner(clampedStart);
    }

    // Floating score / perfect popups & pixel particles
    this.popups = [];
    this.particles = [];

    // Ambient sky entities (stars, clouds, geese V-formation, small plane, jumbo jet)
    this.initAmbientEntities(clampedStart);

    // Persist best floor immediately if startFloor exceeds best?
    // Only persist during actual climbing (not synthetic ?floor=N jumps unless player climbs higher)
    this.allowBestUpdate = clampedStart === 0;

    this.keys.left = false;
    this.keys.right = false;
    this.pointerSteerX = null;

    this.onEvent('reset', { floor: this.floor });
  }

  initAmbientEntities(startFloor) {
    const arng = createPrng((this.seed ^ 0x9E3779B9) >>> 0);

    // Pre-generate 72 twinkling stars in screen-space coordinates
    this.stars = [];
    for (let i = 0; i < 72; i++) {
      this.stars.push({
        x: Math.floor(arng() * (WORLD_W - 8)) + 4,
        y: Math.floor(arng() * (WORLD_H * 0.78)) + 16,
        size: arng() < 0.22 ? 3 : 2,
        phase: arng() * Math.PI * 2,
        speed: 1.6 + arng() * 2.8,
        threshold: i / 72, // earlier stars appear first as starDensity ramps up
        tint: arng() < 0.2 ? '#FFE9A8' : arng() < 0.45 ? '#C8DCFF' : '#FFFFFF',
      });
    }

    // Drifting pixel clouds
    this.clouds = [];
    for (let i = 0; i < 6; i++) {
      this.clouds.push({
        x: Math.floor(arng() * WORLD_W),
        y: 68 + i * 74 + Math.floor(arng() * 26),
        speed: (arng() < 0.5 ? 1 : -1) * (10 + arng() * 14),
        scale: arng() < 0.4 ? 2 : 1.5,
      });
    }

    const stageInfo = getSkyStage(startFloor);

    // V-formation geese flock (active at 50 <= floor < 64)
    this.geese = {
      active: stageInfo.hasGeese,
      x: stageInfo.hasGeese ? 118 : -140,
      y: 238,
      vx: 38,
      wingPhase: 0,
      count: 5,
    };

    // Small pixel airplane with thin white contrail (active at 50 <= floor < 60)
    this.smallPlane = {
      active: stageInfo.hasSmallPlane,
      x: stageInfo.hasSmallPlane ? 240 : WORLD_W + 90,
      y: 122,
      vx: -62,
      dir: -1,
    };

    // Large double-deck Boeing jumbo jet with thick contrail (active at floor >= 60)
    this.jumboJet = {
      active: stageInfo.hasJumboJet,
      x: stageInfo.hasJumboJet ? 190 : -160,
      y: 158,
      vx: 54,
      dir: 1,
    };
  }

  triggerMilestoneBanner(floor) {
    this.banner = {
      text: `${floor}层`,
      subtext: floor === 50 ? '深蓝高空 · 雁阵与飞机' : floor === 60 ? '暗紫星空 · 摇晃加剧!' : '继续向上!',
      timer: 2.6,
      duration: 2.6,
      floor,
    };
    this.onEvent('milestone', { floor });
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    this.storage.setBool(STORAGE_KEYS.musicEnabled, this.musicEnabled);
    this.onEvent('audioToggle', { musicEnabled: this.musicEnabled, sfxEnabled: this.sfxEnabled });
    return this.musicEnabled;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    this.storage.setBool(STORAGE_KEYS.sfxEnabled, this.sfxEnabled);
    this.onEvent('audioToggle', { musicEnabled: this.musicEnabled, sfxEnabled: this.sfxEnabled });
    return this.sfxEnabled;
  }

  togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.onEvent('pause', {});
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.onEvent('resume', {});
    }
    return this.mode;
  }

  /**
   * Queue a jump (optionally aimed toward a world X coordinate from tap/click).
   */
  requestJump(targetX = null) {
    if (this.mode === 'gameover') {
      this.reset({ startFloor: 0 });
      return true;
    }
    if (this.mode !== 'playing') return false;
    this.player.jumpBufferTimer = PHYSICS.jumpBufferTime;
    this.player.bufferedTargetX = typeof targetX === 'number' ? targetX : null;
    return this.tryConsumeJump();
  }

  /**
   * Trigger rocket jetpack boost (+3 floors) when energy is full.
   */
  activateJetpack() {
    if (this.mode !== 'playing') return false;
    if (this.jetpackEnergy < 100 || this.player.jetpacking || this.player.dead) return false;

    this.jetpackEnergy = 0;
    this.player.jetpacking = true;
    this.player.grounded = false;
    this.jetpackTimer = 0;

    const targetFloor = Math.max(this.currentFloor, this.floor) + JETPACK.boostFloors;
    this.ensureTowerGenerated(targetFloor + 20);
    this.jetpackTargetFloor = targetFloor;
    this.jetpackStartY = this.player.y;
    this.jetpackEndY = this.platforms[targetFloor].y - 16;

    this.spawnParticles(this.player.x, this.player.y, '#FF6B2B', 14);
    this.onEvent('jetpack', { targetFloor });
    return true;
  }

  tryConsumeJump() {
    const p = this.player;
    if (p.jetpacking || p.dead) return false;
    if (p.jumpBufferTimer <= 0) return false;
    if (!p.grounded && p.coyoteTimer <= 0) return false;

    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.vy = PHYSICS.jumpVy;
    p.squash = 1.24;

    if (typeof p.bufferedTargetX === 'number') {
      // Exact ballistic lead for airDrag=0.25 over descending landing window (~0.64s)
      const dx = p.bufferedTargetX - p.x;
      const desiredVx = clamp(dx / 0.62, -PHYSICS.maxHorizSpeed, PHYSICS.maxHorizSpeed);
      p.vx = desiredVx;
      if (Math.abs(desiredVx) > 8) p.facing = desiredVx >= 0 ? 1 : -1;
      p.bufferedTargetX = null;
    } else if (this.keys.left && !this.keys.right) {
      p.vx = Math.min(p.vx, -PHYSICS.maxHorizSpeed * 0.72);
      p.facing = -1;
    } else if (this.keys.right && !this.keys.left) {
      p.vx = Math.max(p.vx, PHYSICS.maxHorizSpeed * 0.72);
      p.facing = 1;
    }

    this.spawnParticles(p.x, p.y, '#FFE484', 6);
    this.onEvent('jump', { floor: this.currentFloor });
    return true;
  }

  ensureTowerGenerated(neededFloor) {
    while (this.platforms.length <= neededFloor) {
      const next = generateNextPlatform(this.platforms[this.platforms.length - 1], this.rng);
      updatePlatformMotion(next, this.time);
      this.platforms.push(next);
    }
  }

  spawnParticles(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 40 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.55,
        size: Math.random() < 0.5 ? 3 : 4,
        color,
      });
    }
  }

  addPopup(x, y, text, color = '#FFD426') {
    this.popups.push({
      x,
      y,
      text,
      color,
      life: 0.9,
      maxLife: 0.9,
    });
  }

  /**
   * Advance game simulation by dt seconds (clamped to prevent spiral of death).
   */
  step(rawDt) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.05);
    if (dt <= 0) return;

    if (this.mode === 'paused') return;

    if (this.mode === 'gameover') {
      this.deathTime += dt;
      this.updateParticlesAndPopups(dt);
      this.updateAmbientEntities(dt);
      return;
    }

    this.time += dt;

    // Ensure enough platforms above current altitude
    this.ensureTowerGenerated(this.floor + 26);

    // Update active visible + nearby platform motions
    const minActive = Math.max(0, this.floor - 8);
    const maxActive = Math.min(this.platforms.length - 1, this.floor + 20);
    for (let i = minActive; i <= maxActive; i++) {
      const plat = this.platforms[i];
      updatePlatformMotion(plat, this.time);
      if (plat.perfectGlint > 0) plat.perfectGlint = Math.max(0, plat.perfectGlint - dt);
    }

    // Update player
    if (this.player.jetpacking) {
      this.updateJetpackFlight(dt);
    } else {
      this.updatePlayerPhysics(dt, minActive, maxActive);
    }

    // Smooth visual floor for continuous sky gradient transitions
    this.visualFloor += (this.floor - this.visualFloor) * Math.min(1, dt * 4.5);
    if (Math.abs(this.floor - this.visualFloor) < 0.005) {
      this.visualFloor = this.floor;
    }

    // Camera smoothly tracks upward; allows falling 1 floor to recover while maintaining upward pressure
    const desiredCamY = this.player.y - WORLD_H * 0.62;
    const minCamY = this.platforms[this.floor].y - WORLD_H * 0.66;
    const targetCamY = Math.min(desiredCamY, minCamY);
    if (targetCamY < this.highestCameraY) {
      this.highestCameraY = targetCamY;
    }
    // Keep camera near the highest reached zone (never drops below highestCameraY + 130)
    const clampedTargetCamY = Math.min(targetCamY, this.highestCameraY + 40);
    this.cameraY += (clampedTargetCamY - this.cameraY) * Math.min(1, dt * 7.5);

    // Milestone banner timer
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }

    // Particles, popups, ambient sky entities
    this.updateParticlesAndPopups(dt);
    this.updateAmbientEntities(dt);

    // Check fall-out-of-screen Game Over (impossible on floor 0 lobby)
    if (this.floor >= 1 && this.player.y > this.cameraY + WORLD_H + 38) {
      this.triggerGameOver();
    }
  }

  updateJetpackFlight(dt) {
    const p = this.player;
    this.jetpackTimer += dt;
    const t = clamp(this.jetpackTimer / JETPACK.boostDuration, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const targetPlat = this.platforms[this.jetpackTargetFloor];

    p.y = this.jetpackStartY + (this.jetpackEndY - this.jetpackStartY) * ease;
    p.x += (targetPlat.x - p.x) * Math.min(1, dt * 10);
    p.vx = 0;
    p.vy = -120;

    if (Math.random() < 0.7) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 10,
        y: p.y + 2,
        vx: (Math.random() - 0.5) * 40,
        vy: 90 + Math.random() * 80,
        life: 0.25,
        maxLife: 0.25,
        size: 4,
        color: Math.random() < 0.5 ? '#FF5E1A' : '#FFE44D',
      });
    }

    if (t >= 1) {
      p.jetpacking = false;
      p.vy = 20;
      p.x = targetPlat.x;
      p.y = getPlatformSurfaceY(targetPlat, p.x);
      this.landOnPlatform(targetPlat, true);
    }
  }

  updatePlayerPhysics(dt, minActive, maxActive) {
    const p = this.player;

    // Timers
    if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }
    if (!p.grounded && p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }
    p.squash += (1 - p.squash) * Math.min(1, dt * 14);
    p.animPhase += dt * (p.grounded ? 6 : 12);

    // Horizontal steering from keyboard or active pointer drag
    let steerDir = 0;
    if (this.keys.left) steerDir -= 1;
    if (this.keys.right) steerDir += 1;

    const accel = p.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
    if (steerDir !== 0) {
      p.vx += steerDir * accel * dt;
      p.vx = clamp(p.vx, -PHYSICS.maxHorizSpeed, PHYSICS.maxHorizSpeed);
      p.facing = steerDir > 0 ? 1 : -1;
    } else if (typeof this.pointerSteerX === 'number') {
      // Damped proportional-velocity tracking toward pointer X (responsive, zero overshoot)
      const dx = this.pointerSteerX - p.x;
      const targetVx = clamp(dx * 6.0, -PHYSICS.maxHorizSpeed, PHYSICS.maxHorizSpeed);
      p.vx += (targetVx - p.vx) * Math.min(1, dt * 11);
      if (Math.abs(dx) > 6) p.facing = dx >= 0 ? 1 : -1;
    } else if (p.grounded) {
      p.vx *= Math.exp(-PHYSICS.groundFriction * dt);
      if (Math.abs(p.vx) < 2) p.vx = 0;
    } else {
      p.vx *= Math.exp(-PHYSICS.airDrag * dt);
    }

    // Consume buffered jump if eligible
    this.tryConsumeJump();

    if (p.grounded) {
      const standPlat = this.platforms[p.standingFloor];
      if (!standPlat) {
        p.grounded = false;
      } else {
        // Ride horizontal sway of standing building block
        p.x += (standPlat.x - standPlat.prevX);

        // At floor >= 60, strong tilt applies a fair downhill slide nudge
        if (standPlat.floor >= 60 && Math.abs(standPlat.tilt) > 0.1) {
          p.x += Math.sin(standPlat.tilt) * PHYSICS.tiltSlideFactor * dt;
        }

        // Apply walking velocity
        p.x += p.vx * dt;
        p.x = clamp(p.x, PLAYER_W / 2 + 4, WORLD_W - PLAYER_W / 2 - 4);

        if (isWithinPlatformX(standPlat, p.x, PLAYER_W)) {
          p.y = getPlatformSurfaceY(standPlat, p.x);
          p.vy = 0;
        } else {
          // Stepped off platform edge -> start coyote time
          p.grounded = false;
          p.coyoteTimer = PHYSICS.coyoteTime;
        }
      }
      return;
    }

    // Airborne integration
    const prevY = p.y;
    p.vy += PHYSICS.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Soft wall bounce so player never gets trapped outside screen edges
    const minX = PLAYER_W / 2 + 4;
    const maxX = WORLD_W - PLAYER_W / 2 - 4;
    if (p.x < minX) {
      p.x = minX;
      if (p.vx < 0) p.vx = -p.vx * 0.35;
    } else if (p.x > maxX) {
      p.x = maxX;
      if (p.vx > 0) p.vx = -p.vx * 0.35;
    }

    // Descending collision check against platforms
    if (p.vy >= 0) {
      for (let i = maxActive; i >= minActive; i--) {
        const plat = this.platforms[i];
        const res = testPlatformLanding(plat, p.x, prevY, p.y, p.vy, PLAYER_W);
        if (res.hit) {
          p.y = res.surfaceY;
          this.landOnPlatform(plat, res.isPerfect);
          break;
        }
      }
    }
  }

  landOnPlatform(plat, isPerfect) {
    const p = this.player;
    p.vy = 0;
    p.vx *= 0.25;
    p.grounded = true;
    p.standingFloor = plat.floor;
    p.coyoteTimer = 0;
    p.squash = 0.78;
    this.currentFloor = plat.floor;

    if (!plat.landed && plat.floor > this.floor) {
      const gainedFloors = plat.floor - this.floor;
      const prevFloor = this.floor;
      this.floor = plat.floor;
      plat.landed = true;
      this.allowBestUpdate = true;

      if (isPerfect) {
        this.perfectStreak += 1;
        this.combo = Math.min(5, this.combo + 1);
        plat.perfectGlint = 0.65;
        this.spawnParticles(plat.x, plat.y, '#FFF275', 10);
      } else {
        this.perfectStreak = 0;
        this.combo = 1;
      }

      let points = gainedFloors * 10 * this.combo + (isPerfect ? 15 : 0);
      if (prevFloor < 50 && this.floor >= 50) {
        points += 200;
        this.triggerMilestoneBanner(50);
      }
      if (prevFloor < 60 && this.floor >= 60) {
        points += 300;
        this.triggerMilestoneBanner(60);
      }
      if (this.floor >= 70 && Math.floor(prevFloor / 10) < Math.floor(this.floor / 10)) {
        points += 150;
        this.triggerMilestoneBanner(Math.floor(this.floor / 10) * 10);
      }

      this.score += points;

      // Charge jetpack energy
      const energyGain = gainedFloors * JETPACK.chargePerFloor + (isPerfect ? JETPACK.perfectBonusCharge : 0);
      this.jetpackEnergy = clamp(this.jetpackEnergy + energyGain, 0, 100);

      // Update localStorage best records
      if (this.allowBestUpdate) {
        if (this.floor > this.bestFloor) {
          this.bestFloor = this.floor;
          this.storage.setInt(STORAGE_KEYS.bestFloor, this.bestFloor);
        }
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.storage.setInt(STORAGE_KEYS.bestScore, this.bestScore);
        }
      }

      const label = isPerfect ? `PERFECT +${points}` : `+${points}`;
      this.addPopup(p.x, p.y - 40, label, isPerfect ? '#FFF05A' : '#FFFFFF');
      this.onEvent(isPerfect ? 'perfectLand' : 'land', { floor: this.floor, points, combo: this.combo });
    } else {
      this.onEvent('stepLand', { floor: plat.floor });
    }

    // Immediately fire buffered jump if player tapped slightly before touchdown
    if (p.jumpBufferTimer > 0) {
      this.tryConsumeJump();
    }
  }

  triggerGameOver() {
    if (this.mode === 'gameover') return;
    this.mode = 'gameover';
    this.player.dead = true;
    this.deathTime = 0;

    if (this.allowBestUpdate) {
      if (this.floor > this.bestFloor) {
        this.bestFloor = this.floor;
        this.storage.setInt(STORAGE_KEYS.bestFloor, this.bestFloor);
      }
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.storage.setInt(STORAGE_KEYS.bestScore, this.bestScore);
      }
    }

    this.onEvent('gameover', { floor: this.floor, score: this.score, bestFloor: this.bestFloor });
  }

  updateParticlesAndPopups(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 320 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 36 * dt;
      pop.life -= dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  updateAmbientEntities(dt) {
    const stage = getSkyStage(this.visualFloor);

    // Clouds drift endlessly
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > WORLD_W + 70) c.x = -70;
      if (c.x < -70) c.x = WORLD_W + 70;
    }

    // Geese V-formation (50 <= floor < 64)
    if (stage.hasGeese) {
      this.geese.active = true;
      this.geese.x += this.geese.vx * dt;
      this.geese.wingPhase += dt * 7.5;
      if (this.geese.x > WORLD_W + 120) {
        this.geese.x = -110;
        this.geese.y = 140 + ((this.floor * 29) % 130);
      }
    } else {
      this.geese.active = false;
    }

    // Small plane with contrail (50 <= floor < 60)
    if (stage.hasSmallPlane) {
      if (!this.smallPlane.active) {
        this.smallPlane.active = true;
        this.smallPlane.x = WORLD_W + 50;
        this.smallPlane.y = 115;
      }
      this.smallPlane.x += this.smallPlane.vx * dt;
      if (this.smallPlane.x < -120) {
        this.smallPlane.x = WORLD_W + 80;
        this.smallPlane.y = 95 + ((Math.floor(this.time * 13) * 19) % 120);
      }
    } else {
      this.smallPlane.active = false;
    }

    // Large double-deck Boeing jumbo jet (floor >= 60)
    if (stage.hasJumboJet) {
      if (!this.jumboJet.active) {
        this.jumboJet.active = true;
        this.jumboJet.x = -90;
        this.jumboJet.y = 152;
      }
      this.jumboJet.x += this.jumboJet.vx * dt;
      if (this.jumboJet.x > WORLD_W + 160) {
        this.jumboJet.x = -120;
        this.jumboJet.y = 120 + ((Math.floor(this.time * 17) * 23) % 130);
      }
    } else {
      this.jumboJet.active = false;
    }
  }

  /**
   * Read-only diagnostic snapshot for HUD, debugging, and Playwright E2E assertions.
   */
  getSnapshot() {
    const stageInfo = getSkyStage(this.visualFloor);
    const swayInfo = getSwayParams(this.floor);
    const nextPlat = this.platforms[this.currentFloor + 1] || null;
    const standPlat = this.platforms[this.currentFloor] || null;

    return {
      mode: this.mode,
      floor: this.floor,
      currentFloor: this.currentFloor,
      visualFloor: Number(this.visualFloor.toFixed(3)),
      score: this.score,
      combo: this.combo,
      bestFloor: this.bestFloor,
      bestScore: this.bestScore,
      jetpackEnergy: Math.round(this.jetpackEnergy),
      musicEnabled: this.musicEnabled,
      sfxEnabled: this.sfxEnabled,
      stage: stageInfo.stage,
      stageId: stageInfo.stageId,
      stageLabel: stageInfo.label,
      deepBlueBlend: Number(stageInfo.deepBlueBlend.toFixed(3)),
      purpleBlend: Number(stageInfo.purpleBlend.toFixed(3)),
      starDensity: Number(stageInfo.starDensity.toFixed(3)),
      visibleStars: stageInfo.hasStars
        ? this.stars.filter((s) => s.threshold <= stageInfo.starDensity).length
        : 0,
      hasGeese: this.geese.active,
      hasSmallPlane: this.smallPlane.active,
      hasJumboJet: this.jumboJet.active,
      skyPalette: stageInfo.palette,
      swayAmp: Number(swayInfo.ampX.toFixed(2)),
      tiltAmp: Number(swayInfo.tiltAmp.toFixed(4)),
      bannerText: this.banner ? this.banner.text : null,
      player: {
        x: Number(this.player.x.toFixed(1)),
        y: Number(this.player.y.toFixed(1)),
        vx: Number(this.player.vx.toFixed(1)),
        vy: Number(this.player.vy.toFixed(1)),
        grounded: this.player.grounded,
        screenX: Number(this.player.x.toFixed(1)),
        screenY: Number((this.player.y - this.cameraY).toFixed(1)),
      },
      standingPlatform: standPlat
        ? {
            floor: standPlat.floor,
            x: Number(standPlat.x.toFixed(1)),
            y: Number(standPlat.y.toFixed(1)),
            w: standPlat.w,
            tilt: Number(standPlat.tilt.toFixed(4)),
            screenX: Number(standPlat.x.toFixed(1)),
            screenY: Number((standPlat.y - this.cameraY).toFixed(1)),
          }
        : null,
      nextPlatform: nextPlat
        ? {
            floor: nextPlat.floor,
            x: Number(nextPlat.x.toFixed(1)),
            y: Number(nextPlat.y.toFixed(1)),
            w: nextPlat.w,
            swayAmp: Number(nextPlat.swayAmp.toFixed(2)),
            tilt: Number(nextPlat.tilt.toFixed(4)),
            screenX: Number(nextPlat.x.toFixed(1)),
            screenY: Number((nextPlat.y - this.cameraY).toFixed(1)),
          }
        : null,
      cameraY: Number(this.cameraY.toFixed(1)),
    };
  }
}
