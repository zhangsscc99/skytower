import { WORLD_W, WORLD_H, PALETTE } from './config.js';
import { getSkyStage } from './stages.js';

/**
 * Interactive UI hitboxes in logical 390x844 coordinates.
 * Shared between renderer & pointer input handler so visuals and hitboxes always match 1:1.
 */
export const HUD_RECTS = {
  btnMusic: { x: WORLD_W - 74, y: 12, w: 62, h: 24 },
  btnSfx: { x: WORLD_W - 74, y: 40, w: 62, h: 24 },
  btnMenu: { x: WORLD_W - 74, y: 68, w: 62, h: 24 },
  btnJetpack: { x: 14, y: WORLD_H - 96, w: 120, h: 42 },
  // Overlay buttons (centered)
  btnResume: { x: 95, y: 390, w: 200, h: 48 },
  btnMenuRestart: { x: 95, y: 454, w: 200, h: 48 },
  btnRetry: { x: 85, y: 472, w: 220, h: 56 },
};

export function hitTestRect(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/**
 * Crisp pixel-art Canvas 2D renderer for Skytower.
 * Uses cached offscreen strips/layers for sky gradients, milestone banners,
 * and static HUD controls so 60fps stays lightweight even on low-end mobile GPUs.
 */
export class SkytowerRenderer {
  constructor(ctx, sprites) {
    this.ctx = ctx;
    this.sprites = sprites;

    // Offscreen caches to avoid per-frame gradient/CJK stroke/text rasterization
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = WORLD_W;
    this.skyCanvas.height = WORLD_H;
    this.skyCtx = this.skyCanvas.getContext('2d', { alpha: false });
    this.lastSkyKey = '';

    this.bannerCache = document.createElement('canvas');
    this.bannerCache.width = 240;
    this.bannerCache.height = 136;
    this.bannerCacheCtx = this.bannerCache.getContext('2d');
    this.lastBannerKey = '';

    this.hudCache = document.createElement('canvas');
    this.hudCache.width = WORLD_W;
    this.hudCache.height = WORLD_H;
    this.hudCtx = this.hudCache.getContext('2d');
    this.lastHudKey = '';
  }

  render(game) {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const stage = getSkyStage(game.visualFloor);

    // 1. Sky gradient background (cached 1x844 strip)
    this.drawSky(ctx, stage);

    // 2. Distant city skyline at low floors (<14)
    if (game.visualFloor < 14) {
      this.drawCitySkyline(ctx, game.visualFloor);
    }

    // 3. Twinkling stars (starting at floor 60, batched by alpha bucket)
    if (stage.hasStars && stage.starDensity > 0) {
      this.drawStars(ctx, game, stage.starDensity);
    }

    // 4. Pixel clouds
    this.drawClouds(ctx, game, stage.cloudTarget);

    // 5. Wild geese V-formation (50 <= floor < 64)
    if (game.geese.active) {
      this.drawGeese(ctx, game.geese);
    }

    // 6. Small white airplane + pixel contrail (50 <= floor < 60)
    if (game.smallPlane.active) {
      this.drawSmallPlane(ctx, game.smallPlane);
    }

    // 7. Double-deck Boeing jumbo jet + bold pixel contrail (floor >= 60)
    if (game.jumboJet.active) {
      this.drawJumboJet(ctx, game.jumboJet);
    }

    // 8. Yellow building block platforms (with sway & tilt)
    this.drawPlatforms(ctx, game);

    // 9. Onboarding target arrow on first 3 floors (zero-modal teaching)
    if (game.mode === 'playing' && game.floor < 3) {
      this.drawOnboardingHint(ctx, game);
    }

    // 10. Pixel particles
    this.drawParticles(ctx, game);

    // 11. Climber character
    this.drawPlayer(ctx, game);

    // 12. Floating score / perfect popups
    this.drawPopups(ctx, game);

    // 13. Big bold milestone banner ("50层" / "60层", cached offscreen)
    if (game.banner) {
      this.drawMilestoneBanner(ctx, game.banner);
    }

    // 14. HUD (top-left floor/combo, top-right 3 pixel buttons, bottom-left tower+jetpack, bottom-right score)
    this.drawHud(ctx, game, stage);

    // 15. Pause / Menu or Instant Game Over overlay
    if (game.mode === 'paused') {
      this.drawPauseOverlay(ctx, game);
    } else if (game.mode === 'gameover') {
      this.drawGameOverOverlay(ctx, game);
    }
  }

  drawSky(ctx, stage) {
    const key = `${stage.palette.topCss}|${stage.palette.midCss}|${stage.palette.botCss}`;
    if (key !== this.lastSkyKey) {
      this.lastSkyKey = key;
      const sctx = this.skyCtx;
      const grad = sctx.createLinearGradient(0, 0, 0, WORLD_H);
      grad.addColorStop(0, stage.palette.topCss);
      grad.addColorStop(0.55, stage.palette.midCss);
      grad.addColorStop(1, stage.palette.botCss);
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    ctx.drawImage(this.skyCanvas, 0, 0);
  }

  drawCitySkyline(ctx, visualFloor) {
    const offset = Math.round(visualFloor * 26);
    const baseY = WORLD_H - 120 + offset;
    if (baseY > WORLD_H + 40) return;

    const buildings = [
      [0, 56, 130], [50, 48, 175], [94, 62, 115], [150, 52, 190],
      [198, 60, 140], [254, 54, 168], [304, 46, 125], [346, 48, 155],
    ];
    ctx.fillStyle = '#0B1528';
    for (const [bx, bw, bh] of buildings) {
      ctx.fillRect(bx, baseY - bh + 120, bw, bh + 80);
    }
    ctx.fillStyle = '#253D63';
    for (const [bx, bw, bh] of buildings) {
      for (let wy = baseY - bh + 132; wy < baseY + 110; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 12) {
          if ((wx + wy) % 3 !== 0) {
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
    }
  }

  drawStars(ctx, game, starDensity) {
    // Batch stars into 3 alpha buckets to avoid 72 globalAlpha toggles per frame
    const buckets = [[], [], []];
    for (const s of game.stars) {
      if (s.threshold > starDensity) continue;
      const twinkle = 0.45 + 0.55 * Math.sin(game.time * s.speed + s.phase);
      const bi = twinkle > 0.78 ? 2 : twinkle > 0.55 ? 1 : 0;
      buckets[bi].push(s);
    }
    const alphas = [0.42, 0.72, 1.0];
    for (let b = 0; b < 3; b++) {
      const list = buckets[b];
      if (list.length === 0) continue;
      ctx.globalAlpha = alphas[b] * (0.65 + starDensity * 0.35);
      for (const s of list) {
        ctx.fillStyle = s.tint;
        ctx.fillRect(s.x, s.y, s.size, s.size);
        if (b === 2 && s.size === 3) {
          ctx.fillRect(s.x - 2, s.y + 1, 7, 1);
          ctx.fillRect(s.x + 1, s.y - 2, 1, 7);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  drawClouds(ctx, game, cloudTarget) {
    const sprite = this.sprites.ambient.cloud;
    const count = Math.min(cloudTarget, game.clouds.length);
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < count; i++) {
      const c = game.clouds[i];
      const w = Math.round(sprite.width * c.scale);
      const h = Math.round(sprite.height * c.scale);
      ctx.drawImage(sprite, Math.round(c.x - w / 2), Math.round(c.y), w, h);
    }
    ctx.globalAlpha = 1;
  }

  drawGeese(ctx, geese) {
    const offsets = [
      [0, 0],
      [-18, -11],
      [-18, 11],
      [-36, -21],
      [-36, 21],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const flap = Math.sin(geese.wingPhase + i * 0.75) >= 0;
      const sprite = flap ? this.sprites.ambient.gooseUp : this.sprites.ambient.gooseDown;
      const gx = Math.round(geese.x + offsets[i][0]);
      const gy = Math.round(geese.y + offsets[i][1] + (flap ? -1 : 1));
      ctx.drawImage(sprite, gx, gy);
    }
  }

  drawSmallPlane(ctx, plane) {
    const sprite = this.sprites.ambient.smallPlaneLeft;
    const px = Math.round(plane.x);
    const py = Math.round(plane.y);

    // Crisp 3-band pixel contrail stretching right behind the tail (zero gradient allocs)
    const trailStart = px + sprite.width - 2;
    const trailLen = WORLD_W - trailStart + 20;
    if (trailLen > 0) {
      const seg1 = Math.min(trailLen, 90);
      const seg2 = Math.min(Math.max(0, trailLen - 90), 110);
      const seg3 = Math.max(0, trailLen - 200);
      ctx.fillStyle = 'rgba(245, 250, 255, 0.9)';
      ctx.fillRect(trailStart, py + 10, seg1, 3);
      if (seg2 > 0) {
        ctx.fillStyle = 'rgba(210, 232, 255, 0.52)';
        ctx.fillRect(trailStart + 90, py + 10, seg2, 2);
      }
      if (seg3 > 0) {
        ctx.fillStyle = 'rgba(180, 210, 255, 0.22)';
        ctx.fillRect(trailStart + 200, py + 11, seg3, 1);
      }
    }

    ctx.drawImage(sprite, px, py);
  }

  drawJumboJet(ctx, jet) {
    const sprite = this.sprites.ambient.jumboJetRight;
    const jx = Math.round(jet.x);
    const jy = Math.round(jet.y);

    // Bold 3-band pixel contrail stretching left behind the double-deck Boeing
    const trailEnd = jx + 4;
    if (trailEnd > 0) {
      const nearStart = Math.max(0, trailEnd - 110);
      const midStart = Math.max(0, trailEnd - 220);
      if (midStart > 0) {
        ctx.fillStyle = 'rgba(200, 215, 255, 0.22)';
        ctx.fillRect(0, jy + 15, midStart, 2);
      }
      if (nearStart > midStart) {
        ctx.fillStyle = 'rgba(232, 242, 255, 0.56)';
        ctx.fillRect(midStart, jy + 14, nearStart - midStart, 3);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(nearStart, jy + 14, trailEnd - nearStart, 4);
    }

    ctx.drawImage(sprite, jx, jy);
  }

  drawPlatforms(ctx, game) {
    const camY = game.cameraY;
    for (let i = Math.max(0, game.floor - 8); i < game.platforms.length; i++) {
      const plat = game.platforms[i];
      const sy = plat.y - camY;
      if (sy < -110 || sy > WORLD_H + 110) continue;

      const sprite = this.sprites.getBlock(plat.w, plat.h, plat.units);
      const hasTilt = Math.abs(plat.tilt) > 0.002;

      ctx.save();
      ctx.translate(Math.round(plat.x), Math.round(sy));
      if (hasTilt) {
        ctx.rotate(plat.tilt);
      }

      if (plat.floor >= 50 && plat.swayAmp > 0) {
        ctx.fillStyle = 'rgba(210, 224, 245, 0.24)';
        ctx.fillRect(-1, -18, 2, 14);
      }

      ctx.drawImage(sprite, Math.round(-sprite.width / 2), -6);

      if (plat.perfectGlint > 0) {
        const g = plat.perfectGlint / 0.65;
        const r = Math.round(8 + 6 * g);
        ctx.fillStyle = '#FFF7A8';
        ctx.fillRect(-r, 20, r * 2, 2);
        ctx.fillRect(-1, 21 - r, 2, r * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-3, 18, 6, 6);
      }

      ctx.restore();
    }
  }

  drawOnboardingHint(ctx, game) {
    const nextPlat = game.platforms[game.currentFloor + 1];
    if (!nextPlat) return;
    const sx = Math.round(nextPlat.x);
    const sy = Math.round(nextPlat.y - game.cameraY);
    const bob = Math.round(Math.sin(game.time * 6) * 5);

    ctx.fillStyle = '#1A1107';
    ctx.fillRect(sx - 10, sy - 27 + bob, 20, 10);
    ctx.fillRect(sx - 6, sy - 17 + bob, 12, 6);
    ctx.fillStyle = '#FFD426';
    ctx.fillRect(sx - 8, sy - 25 + bob, 16, 6);
    ctx.fillRect(sx - 4, sy - 19 + bob, 8, 5);

    const pillW = 250;
    const pillX = Math.round((WORLD_W - pillW) / 2);
    const pillY = WORLD_H - 146;
    ctx.fillStyle = 'rgba(10, 18, 36, 0.84)';
    ctx.fillRect(pillX, pillY, pillW, 30);
    ctx.strokeStyle = '#FFD426';
    ctx.lineWidth = 2;
    ctx.strokeRect(pillX + 1, pillY + 1, pillW - 2, 28);

    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFF2A6';
    ctx.fillText('点击上方楼块跳跃 · 拖动或方向键微调', WORLD_W / 2, pillY + 15);
  }

  drawPlayer(ctx, game) {
    const p = game.player;
    const sx = Math.round(p.x);
    const sy = Math.round(p.y - game.cameraY);

    let sprite = this.sprites.player.idle;
    if (p.jetpacking || (!p.grounded && p.vy < -40)) {
      sprite = this.sprites.player.jump;
    } else if (!p.grounded && p.vy > 180) {
      sprite = this.sprites.player.fall;
    }

    const scaleX = p.facing * (2 - p.squash);
    const scaleY = p.squash;

    ctx.save();
    ctx.translate(sx, sy);

    if (p.jetpacking) {
      const fLen = 10 + Math.round((Math.sin(game.time * 40) + 1) * 5);
      ctx.fillStyle = '#FF5A1F';
      ctx.fillRect(-7, -2, 14, fLen);
      ctx.fillStyle = '#FFE44D';
      ctx.fillRect(-4, -2, 8, Math.max(4, fLen - 4));
    }

    ctx.scale(scaleX, scaleY);
    const bob = p.grounded ? Math.round(Math.sin(p.animPhase) * 1.2) : 0;
    ctx.drawImage(sprite, Math.round(-sprite.width / 2), -sprite.height + bob);
    ctx.restore();
  }

  drawParticles(ctx, game) {
    const camY = game.cameraY;
    for (const pt of game.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - camY - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(ctx, game) {
    const camY = game.cameraY;
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of game.popups) {
      const alpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
      ctx.globalAlpha = alpha;
      const px = Math.round(pop.x);
      const py = Math.round(pop.y - camY);
      ctx.fillStyle = '#120C06';
      ctx.fillText(pop.text, px + 2, py + 2);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, px, py);
    }
    ctx.globalAlpha = 1;
  }

  bakeMilestoneBanner(banner) {
    const key = `${banner.text}|${banner.subtext}`;
    if (key === this.lastBannerKey) return;
    this.lastBannerKey = key;

    const bctx = this.bannerCacheCtx;
    const cw = this.bannerCache.width;
    const ch = this.bannerCache.height;
    bctx.clearRect(0, 0, cw, ch);

    const cx = cw / 2;
    const cy = 50;

    bctx.font = 'italic 900 54px "Noto Sans SC", "PingFang SC", sans-serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.lineJoin = 'round';
    bctx.lineWidth = 8;
    bctx.strokeStyle = '#120B05';
    bctx.strokeText(banner.text, cx, cy);

    const grad = bctx.createLinearGradient(0, cy - 28, 0, cy + 28);
    grad.addColorStop(0, '#FFF58A');
    grad.addColorStop(0.5, '#FFD426');
    grad.addColorStop(1, '#F29A0E');
    bctx.fillStyle = grad;
    bctx.fillText(banner.text, cx, cy);

    // Subtitle pill
    bctx.font = 'bold 13px sans-serif';
    bctx.fillStyle = 'rgba(12, 16, 32, 0.82)';
    bctx.fillRect(cx - 88, cy + 36, 176, 24);
    bctx.strokeStyle = '#FFD426';
    bctx.lineWidth = 2;
    bctx.strokeRect(cx - 88, cy + 36, 176, 24);
    bctx.fillStyle = '#FFF5C2';
    bctx.fillText(banner.subtext, cx, cy + 48);
  }

  drawMilestoneBanner(ctx, banner) {
    this.bakeMilestoneBanner(banner);

    const progress = 1 - banner.timer / banner.duration;
    let alpha = 1;
    let scale = 1;
    if (progress < 0.14) {
      const t = progress / 0.14;
      scale = 0.65 + 0.45 * t;
      alpha = t;
    } else if (progress < 0.24) {
      scale = 1.1 - ((progress - 0.14) / 0.1) * 0.1;
    } else if (progress > 0.78) {
      alpha = Math.max(0, (1 - progress) / 0.22);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(Math.round(WORLD_W * 0.54), Math.round(WORLD_H * 0.34));
    ctx.scale(scale, scale);
    ctx.drawImage(this.bannerCache, -this.bannerCache.width / 2, -50);
    ctx.restore();
  }

  drawHud(ctx, game, stage) {
    const energyPct = Math.round(game.jetpackEnergy);
    const key = `${game.floor}|${game.bestFloor}|${game.score}|${game.combo}|${stage.stageId}|${game.musicEnabled ? 1 : 0}|${game.sfxEnabled ? 1 : 0}|${energyPct}`;
    if (key !== this.lastHudKey) {
      this.lastHudKey = key;
      const hctx = this.hudCtx;
      hctx.clearRect(0, 0, WORLD_W, WORLD_H);
      hctx.imageSmoothingEnabled = false;

      // --- TOP-LEFT: Floor / Combo counter ---
      hctx.fillStyle = 'rgba(10, 14, 28, 0.74)';
      hctx.fillRect(12, 12, 118, 48);
      hctx.strokeStyle = '#FFD426';
      hctx.lineWidth = 2;
      hctx.strokeRect(12, 12, 118, 48);

      hctx.font = 'bold 20px monospace';
      hctx.textAlign = 'left';
      hctx.textBaseline = 'top';
      hctx.fillStyle = '#140C04';
      hctx.fillText(`${game.floor}层`, 22, 18);
      hctx.fillStyle = PALETTE.uiYellow;
      hctx.fillText(`${game.floor}层`, 20, 16);

      hctx.font = 'bold 11px monospace';
      hctx.fillStyle = '#B8D0F5';
      hctx.fillText(`BEST ${game.bestFloor}F`, 20, 41);

      if (game.combo > 1) {
        hctx.fillStyle = '#FF8C1A';
        hctx.fillRect(88, 17, 36, 18);
        hctx.fillStyle = '#1A1107';
        hctx.font = 'bold 12px monospace';
        hctx.textAlign = 'center';
        hctx.fillText(`x${game.combo}`, 106, 20);
      }

      // Stage badge centered at top
      hctx.font = 'bold 11px sans-serif';
      hctx.textAlign = 'center';
      hctx.textBaseline = 'middle';
      const stagePillBg = stage.stageId === 0
        ? 'rgba(16, 28, 52, 0.74)'
        : stage.stageId === 1
          ? 'rgba(16, 52, 116, 0.82)'
          : 'rgba(56, 20, 92, 0.85)';
      hctx.fillStyle = stagePillBg;
      hctx.fillRect(142, 14, 96, 22);
      hctx.strokeStyle = stage.stageId === 2 ? '#C48CFF' : '#7AA8FF';
      hctx.lineWidth = 1.5;
      hctx.strokeRect(142, 14, 96, 22);
      hctx.fillStyle = '#EEF5FF';
      hctx.fillText(stage.label, 190, 25);

      // --- TOP-RIGHT: 3 stacked pixel buttons (音乐 / 音效 / 主菜单) ---
      this.drawPixelButton(
        hctx,
        HUD_RECTS.btnMusic,
        '音乐',
        game.musicEnabled ? PALETTE.btnMusicBg : '#5A3B3B',
        game.musicEnabled ? PALETTE.btnMusicBorder : '#8A6B6B',
        !game.musicEnabled
      );
      this.drawPixelButton(
        hctx,
        HUD_RECTS.btnSfx,
        '音效',
        game.sfxEnabled ? PALETTE.btnSfxBg : '#3B4866',
        game.sfxEnabled ? PALETTE.btnSfxBorder : '#6A7A99',
        !game.sfxEnabled
      );
      this.drawPixelButton(
        hctx,
        HUD_RECTS.btnMenu,
        '主菜单',
        PALETTE.btnMenuBg,
        PALETTE.btnMenuBorder,
        false
      );

      // --- BOTTOM-LEFT & BOTTOM-RIGHT HUD ---
      this.drawBottomLeftHud(hctx, game);
      this.drawBottomRightHud(hctx, game);
    }

    ctx.drawImage(this.hudCache, 0, 0);

    // Lightweight pulsing outline around jetpack button when 100% charged
    if (energyPct >= 100) {
      const r = HUD_RECTS.btnJetpack;
      const pulse = 0.4 + 0.6 * Math.sin(game.time * 8);
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#FFF58A';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
      ctx.globalAlpha = 1;
    }
  }

  drawPixelButton(ctx, rect, label, bgColor, highlightColor, isMuted) {
    const { x, y, w, h } = rect;
    ctx.fillStyle = '#120E18';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = bgColor;
    ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
    ctx.fillStyle = highlightColor;
    ctx.fillRect(x + 2, y + 2, w - 4, 3);

    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#120E18';
    ctx.fillText(label, x + w / 2 + 1, y + h / 2 + 1);
    ctx.fillStyle = isMuted ? '#B8B8C4' : '#FFFFFF';
    ctx.fillText(label, x + w / 2, y + h / 2);

    if (isMuted) {
      ctx.strokeStyle = '#FF5252';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + h - 5);
      ctx.lineTo(x + w - 8, y + 5);
      ctx.stroke();
    }
  }

  drawBottomLeftHud(ctx, game) {
    const r = HUD_RECTS.btnJetpack;
    const ready = game.jetpackEnergy >= 100;
    const pulse = ready ? (0.5 + 0.5 * Math.sin(game.time * 9)) : 0;

    ctx.fillStyle = 'rgba(10, 14, 28, 0.78)';
    ctx.fillRect(14, WORLD_H - 46, 92, 34);
    ctx.strokeStyle = '#7A8CA8';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, WORLD_H - 46, 92, 34);

    ctx.drawImage(this.sprites.ambient.towerIcon, 22, WORLD_H - 38);
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${String(game.floor).padStart(2, '0')}F`, 50, WORLD_H - 29);

    ctx.fillStyle = ready ? `rgba(255, 140, 26, ${0.26 + pulse * 0.28})` : 'rgba(10, 14, 28, 0.78)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = ready ? '#FFE44D' : '#586A8C';
    ctx.lineWidth = 2;
    ctx.strokeRect(r.x, r.y, r.w, r.h);

    ctx.drawImage(this.sprites.ambient.rocketIcon, r.x + 8, r.y + 11);

    const barX = r.x + 30;
    const barY = r.y + 22;
    const barW = r.w - 38;
    const barH = 10;
    ctx.fillStyle = '#182238';
    ctx.fillRect(barX, barY, barW, barH);
    const fillW = Math.round((barW * game.jetpackEnergy) / 100);
    ctx.fillStyle = ready ? '#FFE44D' : '#FF8C1A';
    ctx.fillRect(barX, barY, fillW, barH);

    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ready ? '#FFF58A' : '#CBD9F0';
    ctx.fillText(ready ? '喷射就绪! 点按' : `喷射 ${Math.round(game.jetpackEnergy)}%`, barX, r.y + 6);
  }

  drawBottomRightHud(ctx, game) {
    const scoreStr = String(game.score).padStart(5, '0');
    const boxW = 128;
    const boxX = WORLD_W - boxW - 14;
    const boxY = WORLD_H - 46;

    ctx.fillStyle = 'rgba(10, 14, 28, 0.78)';
    ctx.fillRect(boxX, boxY, boxW, 34);
    ctx.strokeStyle = '#FFD426';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, 34);

    ctx.drawImage(this.sprites.ambient.scoreIcon, boxX + 10, boxY + 8);

    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#140C04';
    ctx.fillText(scoreStr, boxX + boxW - 9, boxY + 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(scoreStr, boxX + boxW - 10, boxY + 17);
  }

  drawPauseOverlay(ctx, game) {
    ctx.fillStyle = 'rgba(8, 10, 22, 0.78)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const cardX = 48;
    const cardY = 230;
    const cardW = WORLD_W - 96;
    const cardH = 310;
    ctx.fillStyle = '#162038';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = '#FFD426';
    ctx.lineWidth = 4;
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD426';
    ctx.fillText('主菜单 · 暂停', WORLD_W / 2, cardY + 46);

    ctx.font = '14px monospace';
    ctx.fillStyle = '#D2E2FF';
    ctx.fillText(`当前楼层: ${game.floor}层   最高纪录: ${game.bestFloor}层`, WORLD_W / 2, cardY + 92);
    ctx.fillText(`当前得分: ${game.score}`, WORLD_W / 2, cardY + 118);

    this.drawPixelButton(ctx, HUD_RECTS.btnResume, '继续攀登', '#45C443', '#AEFF9E', false);
    this.drawPixelButton(ctx, HUD_RECTS.btnMenuRestart, '重新开始', '#E5A11A', '#FFE484', false);
  }

  drawGameOverOverlay(ctx, game) {
    ctx.fillStyle = 'rgba(8, 6, 18, 0.76)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const cardX = 44;
    const cardY = 248;
    const cardW = WORLD_W - 88;
    const cardH = 312;

    ctx.fillStyle = '#18142B';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = '#FFD426';
    ctx.lineWidth = 4;
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FF6B5A';
    ctx.fillText('坠落失误!', WORLD_W / 2, cardY + 48);

    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = '#FFD426';
    ctx.fillText(`到达 ${game.floor} 层`, WORLD_W / 2, cardY + 102);

    ctx.font = '15px monospace';
    ctx.fillStyle = '#E6EEFF';
    ctx.fillText(`得分 ${String(game.score).padStart(5, '0')}`, WORLD_W / 2, cardY + 140);
    ctx.fillStyle = '#9AD2FF';
    ctx.fillText(`最高纪录 ${game.bestFloor} 层`, WORLD_W / 2, cardY + 170);

    this.drawPixelButton(ctx, HUD_RECTS.btnRetry, '再来一局 (空格/点击)', '#45C443', '#AEFF9E', false);
  }
}
