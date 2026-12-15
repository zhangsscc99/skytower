// 自绘位图。汉字每行 11 位，数字每行 5 位，避免依赖宿主字体。
const glyphs = {
  音: '040 020 3fe 108 090 7ff 000 1fc 104 1fc 104 1fc',
  乐: '00c 1f0 100 240 240 3ff 040 144 242 441 040 0c0',
  效: '104 084 7e4 00f 29a 452 292 10a 10c 28a 44a 011',
  主: '080 040 000 3fe 040 040 1fc 040 040 040 000 7ff',
  菜: '110 7ff 110 00c 3f0 124 088 7ff 0e0 150 64c 040',
  单: '104 088 3fe 222 3fe 222 3fe 020 7ff 020 020 020',
  继: '224 2b5 4ae 7a4 13f 2ae 4b5 7a4 0a4 0a0 6bf 080',
  续: '204 23f 404 79f 100 2bf 491 7a4 03f 008 694 022',
  开: '000 3fe 108 108 108 108 7ff 108 108 108 208 408',
  始: '104 104 108 7e9 25f 240 240 49e 28a 10a 28a 41e',
  暂: '208 7b0 220 53f 7a4 124 744 000 1fc 104 1fc 104 1fc',
  停: '104 11f 200 61e 212 21e 200 23f 221 21e 204 20c',
  再: '7ff 040 040 3fe 242 242 3fe 242 7ff 202 202 206',
  来: '040 040 3fe 040 144 0c8 7ff 0e0 150 248 446 040',
  一: '000 000 000 000 000 7ff 000 000 000 000 000 000',
  局: '3fe 202 3fe 200 3ff 201 2f9 289 289 2f9 401 406',
  层: '3fe 202 3fe 200 2fc 200 3ff 220 244 28a 5fd 401',
  重: '00c 3f0 040 7ff 242 3fe 242 3fe 040 3fe 040 7ff',
  0:'0e 1b 1b 1b 1b 1b 0e', 1:'04 0c 1c 0c 0c 0c 1e',
  2:'0e 1b 03 06 0c 18 1f', 3:'1e 03 03 0e 03 03 1e',
  4:'06 0e 16 16 1f 06 06', 5:'1f 18 18 1e 03 03 1e',
  6:'07 0c 18 1e 1b 1b 0e', 7:'1f 03 06 0c 0c 0c 0c',
  8:'0e 1b 1b 0e 1b 1b 0e', 9:'0e 1b 1b 0f 03 06 1c',
  '+':'00 04 04 1f 04 04 00', x:'00 00 11 0a 04 0a 11',
  '◄':'01 03 0f 1f 0f 03 01', '►':'10 18 1e 1f 1e 18 10',
  '↑':'04 0e 1f 1f 0e 0e 0e',
};

// 独立绘制里程碑的大字字形，数字有衬线，层字上沿略高。
const headline = {
  5: ['..#######','..#######','..##.....','.##......','.##......','.######..','.#######.','......###','......###','......###','......###','..#...###','.##..###.','###..###.','#######..','.#####...'],
  6: ['....####.','...######','..###..##','.###.....','.##......','###.###..','########.','###...###','###...###','###...###','###...###','###...###','###...##.','.##..###.','.######..','..####...'],
  0: ['...####..','..######.','.###..###','.##...###','###...###','###...###','###...###','###...###','###...###','###...###','###...###','###...###','###...##.','.##..###.','.######..','..####...'],
  层: ['.###############','.###############','.###.........###','.###############','.###############','.##.............','.##.###########.','.##.###########.','.##.............','.##.############','.##.############','.##....###......','.##...###..##...','###..###....##..','##..###########.','##..########.###','#.............#.'],
};

function encode(rows) {
  const runs = [];
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/#+/g)) runs.push([m.index, y, m[0].length]);
  });
  return { runs, w: rows[0].length, h: rows.length };
}
const letters = {};
for (const [key, value] of Object.entries(glyphs)) {
  const w = key.charCodeAt(0) >= 0x4e00 ? 11 : 5;
  letters[key] = encode(value.split(' ').map(v => parseInt(v, 16).toString(2).padStart(w, '0').replaceAll('1', '#')));
}
const large = Object.fromEntries(Object.entries(headline).map(([k, v]) => [k, encode(v)]));

export function lettering(ctx, text, cx, cy, size = 2, color = '#fff', headlineMode = false) {
  const word = [...String(text)].map(ch => (headlineMode ? large : letters)[ch]);
  const gap = headlineMode ? 2 : 1;
  const width = word.reduce((w, g) => w + g.w + gap, -gap) * size;
  function pass(ink, pad, dy) {
    ctx.fillStyle = ink;
    let x = Math.round(cx - width / 2);
    for (const g of word) {
      const top = Math.round(cy - g.h * size / 2);
      for (const [i, j, w] of g.runs) {
        const slant = headlineMode ? Math.round((8 - j) * 0.22) : 0;
        ctx.fillRect(x + (i + slant) * size - pad, top + j * size - pad + dy, w * size + pad * 2, size + pad * 2);
      }
      x += (g.w + gap) * size;
    }
  }
  if (headlineMode) pass('#050512', size + 1, size);
  pass('#100c16', headlineMode ? size : 1, 0);
  pass(color, 0, 0);
}
