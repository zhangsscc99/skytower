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

// One 100px room. Draw the bands in pairs of pixels, keeping the edge
// reflections narrow enough that the windows stay darker than the frame.
function bakeBuildingBlock(width, height, units) {
  const { canvas, ctx } = makeCanvas(width, height);
  const rect = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
  const ink = '#140e18';
  const gold = '#ce8109';
  const count = units === 4 ? 4 : units;
  const w = Math.floor(width / count);
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate(i*w,0);
    ctx.scale(w / 100,height / 100);
    rect(0,0,100,100,ink);
    rect(2,8,96,90,'#643209');
    rect(4,10,92,86,gold);
    rect(4,10,92,4,'#ffdf83');
    rect(4,14,92,2,'#ebb662');
    rect(12,22,76,4,'#9b5203');
    rect(10,26,80,56,ink);
    rect(12,82,76,3,'#ffd470');
    rect(12,85,76,2,'#ebb662');
    rect(12,94,76,2,'#bb6805');
    for (const x of [4,88]) {
      rect(x-2,10,12,88,'#4b230d');
      rect(x,10,8,86,'#91520d');
      rect(x,12,6,58,'#bc8126');
      rect(x,12,4,32,'#edb946');
      rect(x,12,2,16,'#fff5bf');
      rect(x+6,10,2,68,'#733e0e');
      rect(x,70,2,26,'#bc8126');
    }
    // Two blue bays, glints on the upper bevel and bottom sill.
    for (const x of [16,56]) {
      rect(x-2,28,32,52,'#090e19');
      rect(x,30,28,48,'#172737');
      rect(x,30,28,14,'#536178');
      rect(x+2,30,24,6,'#91a3b4');
      rect(x+4,30,16,2,'#bdd8e4');
      rect(x+8,32,10,2,'#bdd8e4');
      rect(x+10,34,6,2,'#a1bfcf');
      rect(x+2,44,24,8,'#35495d');
      rect(x+2,56,24,20,'#22344c');
      rect(x+6,36,4,14,'#44586c');
      rect(x+8,38,2,10,'#33465b');
      rect(x+18,34,4,12,'#657991');
      rect(x+20,32,4,6,'#a4bac8');
      rect(x+14,38,2,10,'#44586c');
      rect(x+4,56,4,14,'#35495d');
      rect(x+20,56,4,18,'#35495d');
      rect(x+12,56,2,10,'#172737');
      rect(x+2,72,24,4,'#44586c');
      rect(x+6,74,16,2,'#91a3b4');
      rect(x,52,28,4,'#090e19');
      rect(x+2,52,24,2,'#182131');
    }
    rect(48,28,4,52,'#69707d');
    rect(48,34,2,42,'#b4b4b1');
    rect(48,40,2,22,'#e0dbcf');
    // Brushed metal cornice, end caps and central stud.
    rect(2,2,96,6,'#70666a');
    rect(4,2,90,4,'#afaaa7');
    rect(14,4,68,2,'#e2ded7');
    for (const x of [2,90]) {
      rect(x,2,8,8,'#4e4346');
      rect(x,2,6,6,'#a8a19d');
      rect(x+2,2,2,4,'#f2eede');
    }
    rect(46,0,8,12,'#483529');
    rect(44,2,12,8,'#483529');
    rect(46,4,8,6,'#afaaa7');
    rect(48,4,4,4,'#fcf4de');
    rect(48,12,4,4,'#f9d376');
    ctx.restore();
  }
  return canvas;
}

// Facing right. Boots remain at the origin when the canopy opens.
function bakePlayerSprites() {
  const palette = {
    k:'#100e20', h:'#37090b', H:'#763026', s:'#ffcf95', S:'#c5703c',
    w:'#fff1cc', e:'#271228', c:'#16a6d5', C:'#8ce3f5', b:'#0b638f',
    n:'#021438', N:'#143468', l:'#294777', f:'#171023',
    a:'#16215c', A:'#253e95', i:'#506bd2', t:'#c6ae79',
  };
  const head = [
    '.....kkkkkk.....',
    '....kHHhhhhk....',
    '...kHHhhhhhhk...',
    '...kHhhswwssk...',
    '...khhsssssSk...',
    '...khsssesesk...',
    '...kShssesssk...',
    '....kSssssssk...',
    '.....kSssSSk....',
  ];
  const coat = [
    '....kbCccssk....',
    '...kCCcCcccCk...',
    '..kCCcccccCCck..',
    '..kccbcccccbbk..',
    '..kcbkcccccbsk..',
    '..ksskbbccbbsk..',
    '...kkkbbbbbkk...',
    '....kllllNNk....',
  ];
  const legs = [
    '....kNNNNnnk....',
    '....kNNNkNnnk...',
    '....kNnnkkNnk...',
    '....kNnk.kNnk...',
    '...kNNnk.kNnk...',
    '...knnk..knnk...',
    '...kffkk.kffkk..',
    '...kkkkk.kkkkk..',
  ];
  const leap = [
    '....kNNNNNNkk...',
    '...kNNNkkNNNnk..',
    '..kNNnk..knnnk..',
    '.kNNnk...kffk...',
    'kNnnk....kkkk...',
    'kfnk............',
    'kffk............',
    '.kkk............',
  ];
  const canopy = [
    '........kkk.........',
    '.....kkkAAAkkk......',
    '...kkAAiiiiAAakk....',
    '..kAAiiAAAAAAAaak...',
    '.kAAiAAAAAAaaaaaak..',
    '.kAAAAAAaaaaaakkak..',
    'kkkaaakkkaakkk..kkk.',
    '...kk....kk.........',
    '.........tk.........',
    '.........tk.........',
    '.........tk.........',
    '.........tk.........',
  ];
  const idle = bakePixelGrid([...head,...coat,...legs],palette);
  const arms = [
    '..ksk.cccssk.ksk',
    '..kccCCcccccCcck',
    '...kcccccccccck.',
    '....kbcccccbkk..',
    '.....kcccccbk...',
    '.....kbbccbbk...',
    '.....kbbbbbk....',
    '....kllllNNk....',
  ];
  const jump = bakePixelGrid([...head,...arms,...leap],palette);
  function underUmbrella(colors) {
    const { canvas, ctx } = makeCanvas(40,74);
    ctx.drawImage(bakePixelGrid(canopy,colors),0,0);
    ctx.drawImage(bakePixelGrid([...head,...coat,...leap],colors),6,24);
    ctx.drawImage(bakePixelGrid([
      '...kssk','..ksskk','..kck..','..kck..','..kck..','..kck..',
      '..kck..','..kck..','..kcck.','...kcck','...kbcc','....kbb',
    ],colors),4,20);
    return canvas;
  }
  return {
    idle, jump, fall:underUmbrella(palette),
    visitor:underUmbrella({...palette, h:'#f88019',H:'#ffcb56', c:'#619b20',
      C:'#b9dc46',b:'#4e6e16',n:'#983c10',N:'#cf640a',l:'#ff9f16',
      a:'#a30611',A:'#f00409',i:'#ff4334',f:'#ab1128'}),
  };
}

function bakeAmbientSprites() {
  const cloud = bakePixelGrid([
    '..............wwwww.................',
    '..........wwwwwHHwwwww..www.........',
    '......wwwwwHHHHHHHHHHwwwwwwwww......',
    '.....wwHHHHHHHllHHHHHHHllHHHwww.....',
    '..wwwwwHHHHHllllllHHHHlllllHHHwww...',
    '.wwHHHlllHHlllllllllllllllllllHwww..',
    'wllllllllllllddddllllllllllddddllll.',
    '.dddddddddddddddddddddddddddddddd...',
    '.....bbbbbbbbbbbbbbbbbbbbbbbb.......',
  ],{w:'#d1e3f7',H:'#f1faff',l:'#a2b7c8',d:'#7d97a8',b:'#415566'});
  const paint = {w:'#f8f8f3',l:'#cdd8e3',s:'#989ebc',b:'#709dd5',d:'#243d71',r:'#f26450'};
  const smallPlaneLeft = bakePixelGrid([
    '.............w............wl',
    '............ww...........ww.',
    '...........www..........ww..',
    '..........wwww.........wwl..',
    '..wwwwwwwwwwwwwwwwwwwwwwl...',
    '.wwwwwwwwwwwwwwwwwwwwwww....',
    'lllllllllllllllllllllll.....',
    '.........wwwww..............',
    '..........wwwww.............',
    '............wwww............',
    '.............wwwww..........',
    '...............lll..........',
  ],paint);
  const jumboJetRight = bakePixelGrid([
    '................w.....................',
    'w...............ww....................',
    'bww.............lwww..................',
    '.bbww............lwwww........wwww....',
    '..bbwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww...',
    '...bbwwwwwwwwwwwwwwwwwwwwwwwwddddwww..',
    '....bbbbbbbbbbbbbbbbbbbbbbbbbbbbbwwwl.',
    '....bdbdbdbdbdbdbdbdbdbdbdbdbdbbbwwwwl',
    '...lwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwl',
    '..lww...rrrrrrrwwwwwwwwwrrrrrrrrrrrrl.',
    '..ww......llllwwwwwwwwlllllllllllll...',
    '.............wwwwwww..................',
    '............wwwwww....................',
    '...........wwwww......................',
    '..........lwww........................',
    '..........ll..........................',
  ],paint);
  const gooseUp = bakePixelGrid(['ww......w.','.ll...ww..','...lswl..w','....sllll.','......s...'],paint,1);
  const gooseDown = bakePixelGrid(['..........','.........w','....sllll.','..lww..s..','ww......l.'],paint,1);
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
    '.......k.......',
    '......kwk......',
    '......kwk......',
    '.....kwltk.....',
    '.....kwltk.....',
    '....kwllltk....',
    '....kwltttk....',
    '...klwlllttk...',
    '...klwlttltk...',
    '..klwwlttlltk..',
    '..klwlttltttk..',
    '.klwwllltllttk.',
    '.klwllltlttttk.',
    '.klwllttlttttk.',
    '.klltttttttttk.',
    'kkkkkkkkkkkkkkk',
  ], {k:'#211827',t:'#625c5c',l:'#938f8b',w:'#ddd4c1'});

  return {
    cloud,
    smallPlaneLeft,
    jumboJetRight,
    gooseUp,
    gooseDown,
    scoreIcon,
    towerIcon,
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
