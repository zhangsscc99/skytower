import { lettering, milestone } from './letters.js';
import { WORLD_W, WORLD_H, PALETTE } from './config.js';
import { clamp, getSkyStage } from './stages.js';

/**
 * Interactive UI hitboxes in logical 390x844 coordinates.
 * Touch targets extend into the gaps between the visible buttons.
 */
export const HUD_RECTS = {
  btnMusic: { x: 307, y: 2, w: 82, h: 32 },
  btnSfx: { x: 307, y: 34, w: 82, h: 32 },
  btnMenu: { x: 307, y: 66, w: 82, h: 32 },
  btnJetpack: { x: 0, y: WORLD_H - 88, w: 84, h: 88 },
  // Overlay buttons (centered)
  btnMenuBoost: { x: 95, y: 518, w: 200, h: 48 },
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
    this.bannerCache.width = 132;
    this.bannerCache.height = 64;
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

    const stage = getSkyStage(game.floor);

    this.drawSky(ctx, getSkyStage(game.visualFloor));

    if (game.visualFloor < 14) {
      this.drawCitySkyline(ctx, game.visualFloor);
    }

    if (stage.hasStars && stage.starDensity > 0) {
      this.drawStars(ctx, game, stage.starDensity);
    }

    this.drawClouds(ctx, game, stage.cloudTarget);

    if (game.geese.active) {
      this.drawGeese(ctx, game.geese);
    }

    if (game.smallPlane.active) {
      this.drawFlight(ctx, game, game.smallPlane, this.sprites.ambient.smallPlaneLeft);
    }

    if (game.jumboJet.active) {
      this.drawFlight(ctx, game, game.jumboJet, this.sprites.ambient.jumboJetRight);
    }

    this.drawPlatforms(ctx, game);

    this.drawVisitor(ctx, game);
    if (game.banner) this.drawMilestoneBanner(ctx, game);

    this.drawParticles(ctx, game);

    this.drawPlayer(ctx, game);

    this.drawPopups(ctx, game);

    this.drawHud(ctx, game);
  }

  drawSky(ctx, stage) {
    const key = `${stage.palette.topCss}|${stage.palette.midCss}|${stage.palette.botCss}|${stage.purpleBlend.toFixed(2)}`;
    if (key !== this.lastSkyKey) {
      this.lastSkyKey = key;
      const sctx = this.skyCtx;
      const grad = sctx.createLinearGradient(0, 0, 0, WORLD_H);
      grad.addColorStop(0, stage.palette.topCss);
      const front = Math.min(1, stage.purpleBlend * 3);
      grad.addColorStop(0.24, stage.palette.midCss);
      grad.addColorStop(0.47, stage.palette.midCss);
      grad.addColorStop(0.78, stage.palette.botCss);
      grad.addColorStop(1, stage.palette.botCss);
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, WORLD_W, WORLD_H);
      if (front > 0) {
        const haze = sctx.createLinearGradient(0,0,0,WORLD_H);
        haze.addColorStop(0, '#281235');
        haze.addColorStop(0.42, '#271434');
        haze.addColorStop(0.58, '#2e1431');
        haze.addColorStop(0.71, '#271434');
        haze.addColorStop(1, '#27143400');
        sctx.globalAlpha = front * Math.min(1,(1-stage.purpleBlend)*1.8);
        sctx.fillStyle = haze;
        sctx.fillRect(0,0,WORLD_W,WORLD_H);
        sctx.globalAlpha = 1;
      }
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
    const alphas = [0.28, 0.48, 0.76];
    for (let b = 0; b < 3; b++) {
      const list = buckets[b];
      if (list.length === 0) continue;
      ctx.globalAlpha = alphas[b] * (0.65 + starDensity * 0.35);
      for (const s of list) {
        ctx.fillStyle = s.tint;
        ctx.fillRect(s.x, (s.y + Math.round(game.skyOffset * 0.25)) % 700, s.size, s.size);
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
      const baseY = game.floor >= 60 ? 535 : c.y;
      const y = (baseY + game.skyOffset + 22) % (WORLD_H + 22) - 22;
      ctx.drawImage(sprite, Math.round(c.x - sprite.width/2), Math.round(y));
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

  drawFlight(ctx, game, plane, sprite) {
    const x = Math.round(plane.x);
    const y = Math.round((plane.y + game.skyOffset + 36) % (WORLD_H + 36)) - 36;
    const dir = plane.dir;
    const tail = x + (dir > 0 ? 0 : sprite.width);
    for (let i=0; i<12; i++) {
      ctx.globalAlpha = (12-i)/13;
      ctx.fillStyle = '#d7e8ff';
      ctx.fillRect(tail - dir * (i*30+2), y + sprite.height/2 + 1, -dir*30, i<3 ? 3 : 2);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(sprite,x,y);
  }

  drawPlatforms(ctx, game) {
    const age = game.time - game.landingTime;
    const top = game.floor + 1;
    if (age < 0.32 && !game.player.jetpacking) {
      // Retract the unloaded hook while the released room is in free fall.
      const x = Math.round(game.platforms[top].x);
      const y = Math.round(120 - age * 460);
      ctx.fillStyle = '#080714';
      ctx.fillRect(x-1,0,2,y);
      ctx.fillStyle = '#c2aa80';
      ctx.fillRect(x-4,y-3,8,6);
      ctx.fillRect(x-1,y+3,2,10);
      ctx.fillRect(x-5,y+12,5,2);
      ctx.fillRect(x-7,y+8,2,5);
    }
    // The crane holds the following room until the player reaches a new floor.
    // Release is cosmetic and finishes before the next descending collision.
    const last = game.player.jetpacking ? game.jetpackTargetFloor : top+1;
    for (let i = Math.max(0, game.floor-4); i <= last; i++) {
      const plat = game.platforms[i];
      const hanging = !game.player.jetpacking && i === top+1;
      const drop = hanging ? 0 : i === top && !game.player.jetpacking ? Math.min(1,age/0.32)**2 : 1;
      const swing = Math.sin(game.time*2.2 + plat.phase);
      const angle = -swing * Math.max(0.12,plat.tiltAmp);
      const liftY = 132 + Math.round(12 * Math.cos(game.time*4.4 + plat.phase*2))
        - (hanging ? Math.round(255*clamp(1-(age-0.32)/0.28,0,1)) : 0);
      const roofY = plat.y - game.cameraY;
      const y = Math.round(liftY + (roofY-liftY)*drop);
      if (y > WORLD_H+40) continue;
      const x = Math.round(plat.x);
      if (hanging && age < 0.32) continue;
      const sprite = this.sprites.getBlock(plat.w, plat.h, plat.units);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle*(1-drop) + drop*plat.tilt);
      if (hanging) {
        ctx.fillStyle = '#080714';
        ctx.fillRect(-1,-220,2,212);
        ctx.fillStyle = '#251822';
        ctx.fillRect(-9,-14,18,16);
        ctx.fillStyle = '#c2aa80';
        ctx.fillRect(-7,-12,14,12);
        ctx.fillStyle = '#f6f1ce';
        ctx.fillRect(-5,-12,8,4);
        ctx.fillStyle = '#514027';
        ctx.fillRect(-3,-8,6,6);
      }
      ctx.drawImage(sprite,-plat.w/2,0);
      if (game.floor === 60 && i >= top) {
        // Golden glints cross the panes and lower sill in F12–13.
        for (const [gx,gy,phase] of [[-22,43,0],[21,32,2],[-24,87,4]]) {
          const r = Math.round(6+5*Math.cos(game.time*6 + phase + i));
          ctx.fillStyle='#fede76';
          for (let j=0;j<r;j+=2) {
            const d = Math.max(1,Math.round((r-j)*0.32));
            ctx.fillRect(gx-j-d,gy-j-d,d*2,d*2);
            ctx.fillRect(gx+j-d,gy+j-d,d*2,d*2);
            ctx.fillRect(gx+j-d,gy-j-d,d*2,d*2);
            ctx.fillRect(gx-j-d,gy+j-d,d*2,d*2);
          }
          ctx.fillStyle='#fffef4';
          ctx.fillRect(gx-2,gy-2,4,4);
        }
      }
      if (plat.perfectGlint>0 || (i===top && (game.floor<3 || game.combo>1))) {
        const r = Math.round(7 + 6*Math.cos(game.time*7));
        ctx.fillStyle = '#ffe68b';
        ctx.fillRect(-25-r,40,r*2,2);
        ctx.fillRect(-26,41-r,2,r*2);
        ctx.fillStyle = '#fffbe9';
        ctx.fillRect(-28,38,6,6);
      }
      ctx.restore();
    }
  }

  drawVisitor(ctx, game) {
    if (game.floor < 4 || game.player.jetpacking) return;
    const t = (game.time + 1.1) % 4;
    if (t >= 2.6) return;
    const roof = game.platforms[game.floor];
    const fromLeft = Math.floor((game.time+1.1) / 4) % 2 === 0;
    const x0 = fromLeft ? -30 : WORLD_W + 30;
    const x = x0 + (roof.x - x0) * t / 2.6;
    const y = WORLD_H * 0.8 - 210 * (1-t/2.6)**2;
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    ctx.scale(fromLeft ? 1 : -1,1);
    ctx.rotate(0.25);
    ctx.globalAlpha = clamp((2.55-t)*2,0,1);
    ctx.drawImage(this.sprites.player.visitor,-20,-74);
    ctx.restore();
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
    const pop = game.popups.at(-1);
    if (!pop || game.combo>1 || game.floor===60) return;
    ctx.globalAlpha = Math.min(1,pop.life*4);
    lettering(ctx,pop.text,195,22,PALETTE.uiYellow,2);
    ctx.globalAlpha = 1;
  }

  drawMilestoneBanner(ctx, game) {
    const { floor, timer } = game.banner;
    if (floor !== this.lastBannerKey) {
      this.lastBannerKey = floor;
      this.bannerCacheCtx.clearRect(0,0,132,64);
      milestone(this.bannerCacheCtx,floor);
    }
    ctx.globalAlpha = Math.min(1,timer*4);
    ctx.drawImage(this.bannerCache,248,496);
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, game) {
    const key = [game.floor,game.score,game.jetpackEnergy,game.musicEnabled,game.sfxEnabled,
      game.combo,game.mode,game.bestFloor,game.bestScore].join('/');
    if(key !== this.lastHudKey) {
      this.lastHudKey = key;
      const h = this.hudCtx;
      h.clearRect(0,0,WORLD_W,WORLD_H);
      lettering(h,game.floor,48,22,PALETTE.uiYellow,2);
      this.drawPixelButton(h,HUD_RECTS.btnMusic,'音乐',0,game.musicEnabled);
      this.drawPixelButton(h,HUD_RECTS.btnSfx,'音效',1,game.sfxEnabled);
      this.drawPixelButton(h,HUD_RECTS.btnMenu,'主菜单',2,true);
      if(game.combo>1 || game.floor === 60) {
        bevel(h,135,16,106,12,'#e9ae27','#fff69c','#322132');
        h.fillStyle='#ffe883';
        h.fillRect(139,20,Math.round(98*game.jetpackEnergy/100),4);
        const star=['.....#.....','....###....','....###....','###########','.#########.','..#######..','..#######..','..###.###..','.###...###.','.#.......#.'];
        star.forEach((row,j)=>{
          for(let i=0;i<row.length;i++) if(row[i]==='#'){
            h.fillStyle=j<5?'#ffeb77':'#fca220';
            h.fillRect(113+i*2,11+j*2,2,2);
          }
        });
        lettering(h,'×'+game.combo,261,22,PALETTE.uiYellow,2);
      }
      h.drawImage(this.sprites.ambient.towerIcon,20,767,30,32);
      const digits = String(game.floor);
      const w = Math.max(36,digits.length*12+8);
      bevel(h,35-w/2,797,w,24,'#d5b849','#fff294','#0c0818');
      lettering(h,digits,35,808,'#fffde9',2);
      for(let i=0;i<3;i++) {
        const charge = clamp(game.jetpackEnergy*3/100-i,0,1);
        const y=806-i*16;
        bevel(h,60,y,14,15,'#504032','#847458','#231b29');
        const fill = Math.round(charge*11);
        h.fillStyle='#eca00a';
        h.fillRect(62,y+13-fill,10,fill);
        if(fill>=4) {
          h.fillStyle='#fff097';
          h.fillRect(62,y+13-fill,8,3);
        }
      }
      const score = String(game.score).padStart(5,'0');
      h.drawImage(this.sprites.ambient.scoreIcon,350-score.length*13,797,20,24);
      lettering(h,score,374-score.length*6.5,810,'#fffdf1',2,1);
      if (game.mode!=='playing') this.drawMenu(h,game);
    }
    ctx.drawImage(this.hudCache,0,0);
  }

  drawPixelButton(ctx,rect,label,index,active) {
    const [edge,light,body] = active ? [
      ['#8a111c','#ff7772','#cc1d25'],
      ['#32329f','#b6c7ff','#6673e5'],
      ['#17642d','#ccff99','#65bc39'],
    ][index] : ['#372f48','#8b89a1','#4c4563'];
    const x = rect.x + 10, y = rect.y + 4;
    bevel(ctx,x,y,64,24,edge,light,body);
    lettering(ctx,label,x+32,y+11,active?'#fbffcd':'#b7acc4',1,1);
  }

  drawMenu(ctx,game) {
    const paused = game.mode === 'paused';
    ctx.fillStyle='rgba(3,4,19,0.65)';
    ctx.fillRect(0,100,WORLD_W,WORLD_H-100);
    bevel(ctx,64,240,262,paused ? 350 : 300,'#bb7418','#fff1a7','#13132b');
    lettering(ctx,game.floor+'层',195,282,PALETTE.uiYellow,3);
    lettering(ctx,'最高'+game.bestFloor+'层',195,325,'#fff7d5',2);
    lettering(ctx,paused?'点击跳跃':game.score+'分',195,358,'#fff7d5',2);
    const button=(r,label)=>{
      bevel(ctx,r.x,r.y,r.w,r.h,'#a46713','#ffe27b','#d48b19');
      lettering(ctx,label,195,r.y+r.h/2,'#fffad5',2);
    };
    if(paused) {
      button(HUD_RECTS.btnResume,'继续');
      button(HUD_RECTS.btnMenuRestart,'再来');
      if (game.jetpackEnergy >= 100) button(HUD_RECTS.btnMenuBoost,'冲刺+3层');
      else lettering(ctx,'冲刺'+Math.floor(game.jetpackEnergy)+'/100',195,541,'#b1b2c8',2);
    } else {
      lettering(ctx,'最高'+game.bestScore+'分',195,398,'#fff7d5',2);
      button(HUD_RECTS.btnRetry,'再来');
    }
  }
}

function bevel(ctx,x,y,w,h,edge,light,body) {
  ctx.fillStyle='#090714';
  ctx.fillRect(x-2,y+2,w+4,h);
  ctx.fillRect(x,y-2,w,h+6);
  ctx.fillStyle=edge;
  ctx.fillRect(x,y+2,w,h-4);
  ctx.fillRect(x+2,y,w-4,h);
  ctx.fillStyle=body;
  ctx.fillRect(x+2,y+2,w-4,h-5);
  ctx.fillStyle=light;
  ctx.fillRect(x+3,y+1,w-6,2);
  ctx.fillRect(x+1,y+3,2,h-7);
}
