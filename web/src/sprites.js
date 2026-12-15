import { PALETTE } from './config.js';

/**
 * Helper to create a crisp pixel-art offscreen canvas.
 */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

/**
 * Draw an ASCII pixel art grid onto an offscreen canvas at integer pixel size `px`.
 */
function bakePixelGrid(rows, colorMap, px = 2) {
  const h = rows.length;
  const w = rows[0].length;
  const { canvas, ctx } = makeCanvas(w * px, h * px);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const col = colorMap[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  return canvas;
}

/**
 * Procedurally bake a crisp pixel-art yellow building block ("楼房块")
 * matching docs/refs/frame-1s.png and frame-11s.png:
 * - Silver-grey metallic roof cornice with centered knob ornament
 * - Bold golden-yellow frame with dark pixel outline & bevel highlights
 * - Recessed dark-blue 2-pane windows with horizontal muntins and specular glints
 */
function bakeBuildingBlock(width, height, units = 1) {
  const p = 2; // 2px pixel grid
  const cw = Math.max(40, Math.round(width / p) * p);
  const ch = Math.max(36, Math.round(height / p) * p);
  const { canvas, ctx } = makeCanvas(cw, ch + 6);

  // Top centered knob ornament (sits above cornice, matching frame-1s.png)
  const midX = Math.floor(cw / 2 / p) * p;
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(midX - 6, 0, 12, 6);
  ctx.fillStyle = PALETTE.blockRoofLight;
  ctx.fillRect(midX - 4, 2, 8, 4);
  ctx.fillStyle = PALETTE.blockGoldLight;
  ctx.fillRect(midX - 2, 2, 4, 2);

  const oy = 6; // body top y

  // Outer dark pixel outline
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(0, oy, cw, ch);

  // Silver-grey roof cornice bar
  ctx.fillStyle = PALETTE.blockRoofDark;
  ctx.fillRect(p, oy + p, cw - p * 2, 8);
  ctx.fillStyle = PALETTE.blockRoofMid;
  ctx.fillRect(p, oy + p, cw - p * 2, 6);
  ctx.fillStyle = PALETTE.blockRoofLight;
  ctx.fillRect(p * 2, oy + p, cw - p * 4, 2);

  // Corner metal rivets on cornice
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(p * 2, oy + p * 2, p, p);
  ctx.fillRect(cw - p * 3, oy + p * 2, p, p);

  // Golden-yellow building body
  const bodyY = oy + 10;
  const bodyH = ch - 12;
  ctx.fillStyle = PALETTE.blockGoldDark;
  ctx.fillRect(p, bodyY, cw - p * 2, bodyH);
  ctx.fillStyle = PALETTE.blockGoldMid;
  ctx.fillRect(p, bodyY, cw - p * 3, bodyH - p);
  // Top & left bright gold highlight bevel
  ctx.fillStyle = PALETTE.blockGoldLight;
  ctx.fillRect(p * 2, bodyY, cw - p * 4, p * 2);
  ctx.fillRect(p, bodyY, p * 2, bodyH - p * 2);

  // Subtle decorative golden crown detail below cornice
  ctx.fillStyle = PALETTE.blockGoldDark;
  ctx.fillRect(p * 2, bodyY + p * 2, cw - p * 4, p);

  // Recessed blue 2-pane windows (1 unit = 2 panes, 2 units = 4 panes, 4 units = ground lobby)
  const windowAreaX = p * 4;
  const windowAreaY = bodyY + p * 4;
  const windowAreaW = cw - p * 8;
  const windowAreaH = bodyH - p * 7;

  if (units >= 4) {
    // Ground lobby: row of 6 tall blue windows + central golden lobby entrance
    const bayCount = 7;
    const gap = 4;
    const bayW = Math.floor((windowAreaW - gap * (bayCount - 1)) / bayCount / p) * p;
    const startX = Math.floor((cw - (bayW * bayCount + gap * (bayCount - 1))) / 2 / p) * p;
    for (let i = 0; i < bayCount; i++) {
      const bx = startX + i * (bayW + gap);
      const isDoor = i === 3;
      drawWindowPane(ctx, bx, windowAreaY, bayW, windowAreaH, p, isDoor);
    }
  } else {
    const paneCount = units === 2 ? 4 : 2;
    const mullion = p * 2;
    const totalMullions = (paneCount - 1) * mullion;
    const paneW = Math.floor((windowAreaW - totalMullions) / paneCount / p) * p;
    const totalW = paneW * paneCount + totalMullions;
    const startX = Math.floor((cw - totalW) / 2 / p) * p;

    // Dark recessed window surround
    ctx.fillStyle = PALETTE.blockOutline;
    ctx.fillRect(startX - p, windowAreaY - p, totalW + p * 2, windowAreaH + p * 2);

    for (let i = 0; i < paneCount; i++) {
      const px = startX + i * (paneW + mullion);
      drawWindowPane(ctx, px, windowAreaY, paneW, windowAreaH, p, false);
    }
  }

  return canvas;
}

function drawWindowPane(ctx, x, y, w, h, p, isGoldenDoor) {
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(x, y, w, h);

  if (isGoldenDoor) {
    ctx.fillStyle = '#4B2A0C';
    ctx.fillRect(x + p, y + p, w - p * 2, h - p);
    ctx.fillStyle = '#FFCE47';
    ctx.fillRect(x + p * 2, y + p * 2, w - p * 4, h - p * 3);
    ctx.fillStyle = '#FFF3B0';
    ctx.fillRect(x + p * 3, y + p * 3, p * 2, h - p * 6);
    return;
  }

  // Deep window interior gradient bands
  ctx.fillStyle = PALETTE.windowDark;
  ctx.fillRect(x + p, y + p, w - p * 2, h - p * 2);

  ctx.fillStyle = PALETTE.windowMid;
  ctx.fillRect(x + p, y + p, w - p * 2, Math.floor((h - p * 2) * 0.65));

  ctx.fillStyle = PALETTE.windowLight;
  ctx.fillRect(x + p * 2, y + p * 2, Math.max(p * 2, Math.floor((w - p * 4) * 0.55)), Math.floor((h - p * 4) * 0.35));

  // Diagonal pixel glass glint
  ctx.fillStyle = PALETTE.windowGlint;
  ctx.fillRect(x + p * 2, y + p * 2, p * 2, p);
  if (w >= 14) {
    ctx.fillRect(x + p * 3, y + p * 3, p * 2, p);
  }

  // Horizontal muntin crossbar (classic building window look)
  const midY = y + Math.floor(h * 0.52 / p) * p;
  ctx.fillStyle = PALETTE.blockOutline;
  ctx.fillRect(x + p, midY, w - p * 2, p);
}

/**
 * Bake red/yellow pixel climber sprites (idle, jump, fall, jetpack).
 */
function bakePlayerSprites() {
  const colors = {
    '.': null,
    'k': '#16110D', // outline
    'r': '#E63935', // bright red helmet / accent
    'R': '#FF756B', // helmet highlight
    's': '#FFD3A6', // face skin
    'e': '#181425', // eyes
    'y': '#FFCC29', // golden yellow vest
    'Y': '#FFF08A', // yellow highlight
    'b': '#2E6BD6', // blue overalls
    'o': '#FF7A1A', // boots / belt
    'w': '#FFFFFF', // white glint
  };

  // Clean 14x15 pixel matrices
  const idleClean = [
    '....kkkkkk....',
    '...krrRRrrk...',
    '..krrrrrrrrk..',
    '..kssssssssk..',
    '..ksessseskk..',
    '...kssssssk...',
    '..kkyyyyyykk..',
    '.kssyYYYYyssk.',
    '.kskyyyyyyksk.',
    '..kkooooookk..',
    '...kbbbbbbk...',
    '...kbbkkbbk...',
    '...kbbkkbbk...',
    '..koookkoook..',
    '..kkkkkkkkkk..',
  ];

  const jumpClean = [
    '.kk.kkkkkk.kk.',
    'ksskrrRRrrkssk',
    'kskrrrrrrrrksk',
    '.kksssssssskk.',
    '..ksessseskk..',
    '...kssssssk...',
    '..kkyyyyyykk..',
    '..kkyYYYYykk..',
    '..kkyyyyyykk..',
    '...kooooook...',
    '..kbbkkkkbbk..',
    '.kbbk....kbbk.',
    '.kook....kook.',
    '.kkkk....kkkk.',
    '..............',
  ];

  const fallClean = [
    '...krrrrrrk...',
    '..krRRrrRRrk..',
    '.krrrrrrrrrrk.',
    '..kk..kk..kk..',
    '....kkkkkk....',
    '...krrRRrrk...',
    '..kssssssssk..',
    '..ksessseskk..',
    '.kssyyyyyyssk.',
    '.kkkyYYYYykkk.',
    '...kooooook...',
    '..kbbk..kbbk..',
    '..kook..kook..',
    '..kkkk..kkkk..',
    '..............',
  ];

  return {
    idle: bakePixelGrid(idleClean, colors, 2),
    jump: bakePixelGrid(jumpClean, colors, 2),
    fall: bakePixelGrid(fallClean, colors, 2),
  };
}

/**
 * Bake pixel cloud, small plane, double-deck Boeing jumbo jet, geese frames, and HUD icons.
 */
function bakeAmbientSprites() {
  const cloud = bakePixelGrid([
    '......kkkkkk........',
    '....kkwwwwwwkk......',
    '..kkwwwwwllwwwkk....',
    '.kwwwwwwwwwwwwwwk...',
    'kwwwwwwwwwwwwlwwwk..',
    'kllwwwwwwwwllllllk..',
    '.kllllllllllllllk...',
    '..kkkkkkkkkkkkkk....',
  ], {
    '.': null,
    'k': '#4A688A',
    'w': '#F2F7FF',
    'l': '#B8D0E8',
  }, 2);

  // Small white pixel airplane facing left (matches frame-1s.png)
  const smallPlaneLeft = bakePixelGrid([
    '................kk..',
    '...............kwwk.',
    '.......kk.....kwwwk.',
    '......kwwk...kwwwwk.',
    '..kkkkwwwwkkkwwwwwk.',
    '.kwwwwwwwwwwwwwwwwk.',
    'kwwwllwwwwwwwwwwllk.',
    '.kkkkkwwwwkkkkkkkk..',
    '......kwwk..........',
    '.......kk...........',
  ], {
    '.': null,
    'k': '#1B2D4F',
    'w': '#F7FAFF',
    'l': '#9AB8DA',
  }, 2);

  // Large double-deck Boeing jumbo jet facing right (matches frame-6s.png: white + blue/red stripes + double deck)
  const jumboJetRight = bakePixelGrid([
    '.kk...................................',
    '.kbbk.................................',
    '.kbbbk.............kkkk...............',
    '.kbbbbk...........kwwwwk..............',
    '.kbbwwbk.........kwwwwwk....kkkkkkk...',
    '.kbbwwwbkkkkkkkkkwwwwwwwkkkkwwwwwwwkk.',
    '.kwwwwwwwwwwwwwwwwwwwwwwwwwwdwdwdwwwlk',
    'kbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbwbk',
    'krrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrk',
    '.kkkkkkkkkkkwwwwwwwkkkkkkkkkkkkkkkkkk.',
    '...........kwwwwwwk...................',
    '..........kwwwwwkk....................',
    '.........kwwwkkk......................',
    '.........kkkk.........................',
  ], {
    '.': null,
    'k': '#171026',
    'w': '#F8FAFF',
    'l': '#C4D7F2',
    'd': '#233A66',
    'b': '#2E6FE8',
    'r': '#E83B3B',
  }, 2);

  // Geese flapping frames (V-formation individual bird)
  const gooseUp = bakePixelGrid([
    '..kk....',
    '.kwwk...',
    '..kwwkk.',
    '...kwwgk',
    '....kkk.',
  ], {
    '.': null,
    'k': '#15223B',
    'w': '#E9F2FF',
    'g': '#A7C0DF',
  }, 2);

  const gooseDown = bakePixelGrid([
    '........',
    '...kkkk.',
    '..kwwwgk',
    '.kwwkkk.',
    '..kk....',
  ], {
    '.': null,
    'k': '#15223B',
    'w': '#E9F2FF',
    'g': '#A7C0DF',
  }, 2);

  // Golden little character icon for bottom-right score HUD (matches frame-11s.png)
  const scoreIcon = bakePixelGrid([
    '..kkkk..',
    '.kyYYyk.',
    '.kykyyk.',
    '..kkkk..',
    '.kyyyyk.',
    'kyYYYYyk',
    'kyyyyyyk',
    '.kykkyk.',
    '.kkkkkk.',
  ], {
    '.': null,
    'k': '#1E1406',
    'y': '#F2B718',
    'Y': '#FFF18A',
  }, 2);

  // Pixel skyscraper tower icon for bottom-left floor badge (matches frame-11s.png)
  const towerIcon = bakePixelGrid([
    '....kk....',
    '...kllk...',
    '..kllllk..',
    '.kllwwllk.',
    '.klwllwlk.',
    'kllwllwllk',
    'klwllllwlk',
    'kllllllllk',
    'kkkkkkkkkk',
  ], {
    '.': null,
    'k': '#191D26',
    'l': '#B8C4D4',
    'w': '#EFF6FF',
  }, 2);

  // Pixel rocket icon for jetpack boost button
  const rocketIcon = bakePixelGrid([
    '...kk...',
    '..krrk..',
    '.krwwrk.',
    '.kwwwwk.',
    '.kwbbwk.',
    'krwwwwrk',
    'krrkkrrk',
    '.koyyok.',
    '..koyk..',
  ], {
    '.': null,
    'k': '#1A1107',
    'r': '#E8433E',
    'w': '#F5F7FA',
    'b': '#4A9BFF',
    'o': '#FF7E1A',
    'y': '#FFE54D',
  }, 2);

  return {
    cloud,
    smallPlaneLeft,
    jumboJetRight,
    gooseUp,
    gooseDown,
    scoreIcon,
    towerIcon,
    rocketIcon,
  };
}

/**
 * Create and cache the complete sprite atlas for the browser renderer.
 */
export function createSpriteBank() {
  const blockCache = new Map();
  const player = bakePlayerSprites();
  const ambient = bakeAmbientSprites();

  return {
    player,
    ambient,
    getBlock(width, height, units) {
      const key = `${Math.round(width)}x${Math.round(height)}u${units}`;
      let sprite = blockCache.get(key);
      if (!sprite) {
        sprite = bakeBuildingBlock(width, height, units);
        blockCache.set(key, sprite);
      }
      return sprite;
    },
  };
}
