// 楼块、人物和景物均由像素矩形绘制。旋转以落脚面中心为原点。
import { PALETTE as P, PHYSICS } from './constants.js';
import { lerpRgb, rgbToCss } from './phases.js';
import { lettering } from './lettering.js';

const px = Math.round;
function box(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}
function sprite(ctx, rows, colors, x, y, unit = 1) {
  rows.forEach((row, j) => {
    for (const m of row.matchAll(/([^.])\1*/g)) {
      box(ctx, colors[m[1]], x + m.index * unit, y + j * unit, m[0].length * unit, unit);
    }
  });
}

export function drawSkyGradient(ctx, width, height, sky) {
  const { top, mid, bot, band } = sky.colors;
  const stops = [[0, sky.colors.horizon], [0.28, top], [0.43, band], [0.57, mid], [0.9, bot], [1, bot]];
  for (let i = 1; i < stops.length; i++) {
    const [a, from] = stops[i - 1];
    const [b, to] = stops[i];
    const n = from === to ? 1 : 24;
    for (let j = 0; j < n; j++) {
      const y = Math.floor((a + (b - a) * j / n) * height);
      box(ctx, rgbToCss(lerpRgb(from, to, j / n)), 0, y, width, Math.ceil((b - a) * height / n) + 1);
    }
  }
}

export function drawStars(ctx, width, height, sky, stars, time, scroll) {
  if (!sky.features.stars) return;
  for (const star of stars) {
    const pulse = 0.54 + 0.28 * Math.sin(time * star.speed + star.phase);
    ctx.globalAlpha = sky.features.starAlpha * pulse;
    box(ctx, star.tint, px(star.u * width), px((star.v * height + scroll) % (height * 0.76)), star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

export function drawPixelCloud(ctx, x, y, unit = 2) {
  sprite(ctx, [
    '..........ww.ww.............',
    '........wwwwwwwwwww.........',
    '.....wwwwwwwwwwwwwwwww......',
    '...wwwwbbwwwwbbwwwwwwwww....',
    '..wbbbbbbbbbbbbbbbbbbbbbww..',
    'bbbbbbdddbbbbbbdddbbbbbbbbbb',
    '..dddddddddddddddddddddddd..',
  ], { w:'#f1f7ff', b:'#b8d0e4', d:'#66839b' }, px(x) - 14 * unit, px(y) - 3 * unit, unit);
}

export function drawGeeseFlock(ctx, x, y, vx, wingPhase) {
  for (let i = -2; i <= 2; i++) {
    const flap = Math.sin(wingPhase + i * 0.85) > 0 ? 1 : -1;
    const bx = px(x - Math.sign(vx) * Math.abs(i) * 21);
    const by = px(y + i * 14);
    for (let j = -3; j <= 3; j++) {
      box(ctx, j === 0 ? '#f4f7ff' : '#aec6dc', bx + j * 2, by - Math.abs(j) * flap, 3, 2);
    }
  }
}

// 机身和尾迹分开绘制。向左飞时反转整个精灵，尾迹始终跟在机尾。
const smallPlane = [
  '.............w......ww',
  '............ww.....ww.',
  '...........www....ww..',
  '..wwwwwwwwwwwwwwwww...',
  'wbbbbbbbbbbbbbbbbww...',
  '.........www......w...',
  '........www...........',
  '.......www............',
  '......www.............',
].map(row => [...row].reverse().join(''));
const jumboPlane = [
  '............w................',
  'w...........ww...............',
  'ww...........www.............',
  '.wb..........wwwww....wwwww..',
  '..wbbbbbbbbbbbbbbbbbbwwbddww.',
  '...bbbbdbdbdbdbdbdbdbbwwwwbww',
  '..wbbbbbbbbbbbwwwwbbbbbbbbbww',
  '.ww..rrrrrrrwwwwwrrrrrrrrrrr.',
  '.....wwwwwwwwwwwwwwwwwwwwww..',
  '..........wwww...............',
  '.........www.................',
  '........ww...................',
];

export function drawPlane(ctx, x, y, vx, jumbo = false) {
  const rows = jumbo ? jumboPlane : smallPlane;
  const half = rows[0].length;
  ctx.save();
  ctx.translate(px(x), px(y));
  ctx.scale(Math.sign(vx), 1);
  for (let i = 0; i < 32; i++) {
    ctx.globalAlpha = 0.95 - i * 0.029;
    box(ctx, '#e0eaff', -half - 2 - (i + 1) * 11, 1, 11, i < 7 ? 3 : 2);
  }
  ctx.globalAlpha = 1;
  sprite(ctx, rows, { w:'#fffaff', b:jumbo ? '#528ed0' : '#cad9ea', d:'#233b62', r:'#f77963' }, -half, -rows.length, 2);
  ctx.restore();
}

export function drawSkyActors(ctx, state, sky, layout) {
  const { width, height, worldOffsetX, worldScale } = layout;
  const drift = -state.cameraY * 0.11;
  const cloudCount = sky.phase === 'deep_blue' ? 2 : 1;
  for (const [i, cloud] of state.clouds.slice(0, cloudCount).entries()) {
    const x = (cloud.x + width * (i ? 0.64 : 0.18) + width + 60) % (width + 60) - 30;
    const y = sky.phase === 'night_low'
      ? height * 0.23 + drift % (height * 0.38)
      : height * 0.1 + (height * (i ? 0.53 : 0.37) + drift) % (height * 0.68);
    drawPixelCloud(ctx, x, y, i ? 1 : 2);
  }
  for (const a of state.skyActors) {
    const x = worldOffsetX + a.x * worldScale;
    const y = height * (a.type === 'geese' ? 0.51 : 0.275) + a.y * 0.25;
    if (a.type === 'geese') drawGeeseFlock(ctx, x, y, a.vx, a.wingPhase);
    else drawPlane(ctx, x, y, a.vx, a.type === 'jumbo_plane');
  }
}

// 每一单元 36×36，双窗、深色窗框、两段玻璃反光和带铆钉的银檐。
function facade(ctx) {
  const rect = (...args) => box(ctx, ...args);
  rect('#130e13', 0, 0, 36, 36);
  rect('#784713', 1, 1, 34, 34);
  rect(P.goldHi, 2, 3, 32, 31);
  rect(P.goldLow, 3, 4, 30, 30);
  rect('#4f3219', 3, 4, 30, 1);
  rect('#ffdc77', 5, 5, 26, 1);
  rect(P.gold, 5, 6, 26, 3);
  rect('#2d190c', 3, 9, 30, 21);
  rect('#ffda70', 5, 30, 26, 1);
  rect('#ffe398', 2, 6, 1, 9);
  rect('#9e651b', 32, 4, 1, 30);
  rect('#494747', 1, 1, 34, 3);
  rect('#97968d', 2, 1, 32, 2);
  rect(P.silver, 5, 1, 26, 1);
  for (const x of [4, 31]) rect('#372b27', x, 1, 1, 4);
  rect('#352d29', 16, 0, 4, 4);
  rect('#655847', 17, 4, 2, 1);
  rect(P.silver, 17, 1, 2, 2);
  rect('#bebdb7', 17, 10, 2, 19);
  rect('#69676b', 18, 10, 1, 19);
  for (const x of [4, 19]) {
    rect('#090d13', x, 10, 13, 19);
    for (const y of [11, 20]) {
      rect(P.glassDark, x + 1, y, 11, 8);
      rect(P.glass, x + 2, y, 9, 6);
      rect('#496373', x + 3, y, 2, 6);
      rect('#668195', x + 7, y + 1, 1, 4);
      rect(P.reflection, x + 2, y === 11 ? y : y + 6, 9, 1);
      rect('#b3c7d6', x + 3, y === 11 ? y : y + 6, 4, 1);
      rect('#111b29', x + 5, y + 3, 1, 4);
    }
  }
}

let tile;
function drawTile(ctx, x, y, size) {
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = 36;
    facade(tile.getContext('2d'));
  }
  ctx.drawImage(tile, x, y, size, size);
}

export function towerAngle(plat) {
  return plat.angle * 0.48;
}

export function drawBuildingBlock(ctx, plat, screenX, screenY, scale, time, suspended = false, stack = 0, release = 0) {
  const side = px(PHYSICS.BLOCK_H * scale);
  const count = plat.panes / 2;
  const left = -px(count * side / 2);
  ctx.save();
  ctx.translate(px(screenX), px(screenY));
  // 已落下的叠塔共用中心摆动，倾角小于绳上的目标。
  ctx.rotate(suspended ? plat.angle : towerAngle(plat));
  if (suspended) {
    const gap = px(release * Math.max(0, screenY));
    box(ctx, '#100e21', -1, -screenY - 100, 2, screenY + 100 - gap);
    if (gap > 0) {
      sprite(ctx, ['..yyy..','..ywy..','...s...','....s..','....s..','.s..s..','..ss...'],
        { y: P.gold, w: '#fff', s: P.silver }, -6, -gap - 10, 2);
    }
    box(ctx, '#181522', -5, -8, 10, 9);
    box(ctx, '#8d8a7a', -3, -9, 6, 2);
    box(ctx, P.silver, -3, -6, 6, 6);
    box(ctx, '#725722', -2, -4, 4, 4);
  }
  for (let i = 0; i < count; i++) {
    const x = left + i * side;
    for (let j = stack; j >= 0; j--) {
      const offset = j ? px(side * 0.12 * Math.sin(j * 2 + plat.floor)) : 0;
      if (j > 0) ctx.globalAlpha = Math.max(0.46, 1 - 0.16 * j);
      drawTile(ctx, x + offset, side * j, side);
      ctx.globalAlpha = 1;
    }
  }
  if (plat.hasSparkle) {
    const k = Math.sin(time * 4 + plat.floor) * 0.5 + 0.5;
    for (const [x, y, v] of [[-0.18, 0.43, k], [0.22, 0.74, 1 - k]]) {
      const r = px(2 + v * 6);
      const sx = px(x * side), sy = px(y * side);
      box(ctx, '#ffe483', sx - r, sy - 1, 2 * r, 2);
      box(ctx, '#ffe483', sx - 1, sy - r, 2, 2 * r);
      box(ctx, '#ffffed', sx - 2, sy - 2, 4, 4);
    }
  }
  ctx.restore();
}

const person = {
  h:P.hair, a:'#573021', f:P.skin, c:P.cheek, w:'#ffe7ad',
  b:P.shirt, s:P.shirtLow, l:'#80e7ff', d:'#133458', p:P.pants, k:'#040518',
};
const head = [
  '....hhhhhh....',
  '...haaaahhh...',
  '..haahhhhhhh..',
  '..hahhffwwfh..',
  '..hhhcfffffc..',
  '..hhcfphffph..',
  '..hfcfpfffpf..',
  '...ccffffffc..',
  '....hcffffc...',
  '.....dcccd....',
];
const body = [
  '...dsbbbblsd..',
  '...dsbbblbbd..',
  '...dsbbbbbsd..',
  '...ddssbbssd..',
  '....dsssssd...',
  '....kdddddk...',
  '....kpppppk...',
];
const feet = ['....kppkppk...', '....kppkppk...', '....kppkppk...', '...kdddkdddk..', '...kkkkkkkkk..'];
const stride = ['...kppkkppk...', '..kppk..kppk..', '.kddk....kppk.', '.kkk.....kdddk', '.........kkkkk'];

export function drawHero(ctx, hero, x, y, scale, rocket, time) {
  const flying = !hero.onGround;
  const umbrella = flying && hero.vy > 0 && !rocket;
  const unit = Math.max(1.5, Math.ceil(PHYSICS.HERO_H * scale / 11) / 2);
  ctx.save();
  ctx.translate(px(x), px(y));
  ctx.scale(hero.facing * unit, unit);
  if (rocket) {
    box(ctx, '#f04d1b', -4, 0, 8, 7);
    box(ctx, '#ffb831', -3, 1, 6, px(8 + Math.sin(time * 50) * 2));
    box(ctx, '#fff4b1', -1, 0, 2, 8);
  }
  const lift = !flying && Math.sin(time * 4) > 0.6 ? 1 : 0;
  if (umbrella) {
    box(ctx, '#100d18', -5, -29, 1, 16);
    sprite(ctx, ['......rrrrrr......','....rrllllllrr....','..rrllrrrllllrrr..','.rrllrrrrrrllrrrr.','rrrrrrrrrrrrrrrrrr','ddrrrddddddrrrdddd'], {r:'#d20d09',l:'#ff4740',d:'#850620'}, -13, -32);
  }
  sprite(ctx, head, person, -7, -22 + lift);
  sprite(ctx, body, person, -7, -12 + lift);
  sprite(ctx, flying || Math.abs(hero.vx) > 20 && Math.sin(time * 20) > 0 ? stride : feet, person, -7, -5);
  if (flying) {
    for (const dir of [-1,1]) {
      box(ctx, P.shirtLow, dir * 5 - 1, -13, 3, 4);
      box(ctx, P.shirt, dir * 6 - 1, -15, 3, 4);
      box(ctx, P.skin, dir * 6 - 1, -17, 3, 3);
    }
  } else {
    sprite(ctx, ['.dbbs.......', '.dbbs....sbbd', '.dssb....sbsd', '..dss....dssd', '..dcc....dccd', '..dff....dffd'], person, -7, -12 + lift);
  }
  ctx.restore();
}

// 17、23、31：侧面飘向塔楼的红伞乘客。独立于可控的蓝衣角色。
export function drawPassenger(ctx, width, x, y, time) {
  const phase = time / 4.6 + 0.24;
  const direction = Math.floor(phase) % 2 ? -1 : 1;
  const t = phase % 1;
  if (t > 0.86) return;
  const u = t / 0.86;
  const start = direction > 0 ? -22 : width + 22;
  ctx.save();
  ctx.translate(px(start + (x - start) * u), px(y - 158 * (1 - u) ** 2 + 38));
  ctx.scale(direction, 1);
  ctx.rotate(0.14 + 0.15 * Math.sin(time * 4));
  box(ctx, '#0c0815', -1, -26, 2, 20);
  sprite(ctx, [
    '......rrrrrr......','....rllllllrrr....','..rlllrrrrrrrrrr..',
    '.rrllrrrrrrrrrrrr.','rrrrrrrrrrrrrrrrrr','dddrrrddddddrrrddd',
  ], {r:'#d20d09',l:'#ff473a',d:'#6c0309'}, -18, -36, 2);
  sprite(ctx, [
    '....fooooo..','...foowwwo..','...oofffff..','...offfpff..','...offfffc..',
    '....goocc...','....gggfg...','....gggg....','...gggg.....','...dggg.....',
    '..ooooo.....','..oooo......','.ooo........','.rr.........','rr..........',
  ], {o:'#d86b05',f:P.skin,w:'#ffe2a2',p:P.pants,c:P.cheek,r:'#a71f19',g:'#79a328',d:'#506721'}, -13, -14, 2);
  ctx.restore();
}

// 像素控件只占命中矩形中心的一小部分，四角各退 2px。
export function drawPixelButton(ctx, rect, label, color, pressed = false) {
  const arrow = ['◄', '►', '↑'].includes(label);
  const big = rect.width > 150 && !arrow;
  const w = big ? 130 : arrow ? 40 : 56;
  const h = big ? 40 : arrow ? 34 : 24;
  const cx = px((rect.left + rect.right) / 2) + (arrow || big ? 0 : 12);
  const inset = { music: 26, menu: -26 }[rect.id] || 0;
  const cy = px((rect.top + rect.bottom) / 2) + inset + (pressed ? 2 : 0);
  const x = cx - w / 2, y = cy - h / 2;
  box(ctx, '#090818', x + 2, y, w - 4, h + 2);
  box(ctx, '#090818', x, y + 2, w, h - 2);
  box(ctx, color, x + 2, y + 2, w - 4, h - 4);
  box(ctx, '#ffffff66', x + 3, y + 2, w - 6, 2);
  box(ctx, '#ffffff44', x + 2, y + 4, 2, h - 8);
  box(ctx, '#00000055', x + 2, y + h - 5, w - 4, 3);
  lettering(ctx, label, cx, cy, big ? 2 : arrow ? 3 : 1, '#fffec7');
}

export function drawMilestoneBanner(ctx, text, x, y, progress, unit = 3) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - progress) * 6);
  lettering(ctx, text, x, y, unit, P.yellow, true);
  ctx.restore();
}

export function drawScoreBadge(ctx, rightX, cy, score) {
  const digits = String(score).padStart(5, '0');
  const x = rightX - digits.length * 12;

  sprite(ctx, ['..yyy..','.yhhhy.','.yhyhy.','..yyy..','...y...','.yyyyy.','y.yyy.y','y.yyy.y','..yyy..','..y.y..','..y.y..'], {y:'#ffc018',h:'#ffed78'}, x - 22, cy - 12, 2);
  lettering(ctx, digits, rightX - digits.length * 6, cy, 2);
}

export function drawRocketHud(ctx, rect, floor, charges, progress) {
  const x = rect.left + 20, y = rect.top + 42;
  sprite(ctx, ['.....h.....','....hws....','....hws....','...hhwss...','...hhwss...','..shhwssh..','..shhwssh..','.hshhwsshs.','.hshhwsshs.','hhshhwsshss','hhshhwsshss'], {h:'#ada697',w:'#e0ddcb',s:'#605a63'}, x - 11, y - 24, 2);
  const w = Math.max(16, String(floor).length * 6 + 4);
  box(ctx, '#d0bb51', x - w + 3, y - 3, 2 * w - 6, 21);
  box(ctx, '#d0bb51', x - w, y, 2 * w, 15);
  box(ctx, '#0a0713', x - w + 3, y - 1, 2 * w - 6, 17);
  box(ctx, '#0a0713', x - w + 2, y + 1, 2 * w - 4, 13);
  lettering(ctx, floor, x, y + 7, 1.5, '#fffdec');
  for (let i = 0; i < 3; i++) {
    const left = x + w + 6, top = y + 6 - i * 14;
    box(ctx, '#17141b', left, top, 14, 14);
    const lit = i < (charges + progress / PHYSICS.ROCKET_FLOORS_PER_CHARGE) * 1.5;
    box(ctx, !lit ? '#4a4451' : charges ? '#eca40e' : '#39afdf', left + 2, top + 2, 10, 10);
    box(ctx, '#ffffff44', left + 2, top + 2, 10, 2);
  }
}

export function drawCombo(ctx, x, y, fraction, combo) {
  box(ctx, P.yellow, x - 49, y - 5, 98, 10);
  box(ctx, '#150f23', x - 48, y - 4, 96, 8);
  box(ctx, '#fff7a3', x - 46, y - 2, px(92 * fraction), 4);
  sprite(ctx, ['.....y.....','....yyy....','....ywy....','yyyywwwyyyy','.yywwwwwyy.','..yywwwyy..','...ywwwy...','..yywywyy..','..yyy.yyy..','..y.....y..'], { y:'#f68c12',w:'#fff27f' },x - 67,y - 10,2);
  lettering(ctx, Math.ceil(fraction * 4) + 'x' + combo, x + 75, y, 1.5, P.yellow);
}

export function drawTutorialArrow(ctx, x, y, time) {
  sprite(ctx, ['..yyy..','..yyy..','..yyy..','yyyyyyy','.yyyyy.','..yyy..','...y...'], {y:P.yellow},px(x) - 10,px(y - 42 + Math.sin(time * 6) * 4),3);
}
