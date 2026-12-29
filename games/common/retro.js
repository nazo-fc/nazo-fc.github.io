/* ガラケー時代ふうの絵。キャラクターは小さな画用紙に図形で描き、輪郭を自動で付ける（画像ファイルなし）。
   Retro.art.名前 = canvas。Retro.url(名前) は <img> 用。Retro.text は縁取り文字 */
const Retro = (() => {
  const INK = '#1b1020', FONT = 'NazoDot,"MS PGothic",Osaka,monospace';
  function make(w, h, paint, ink = INK){
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), dot = (x, y, color) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    const p = {
      r: (x, y, a, b, color) => { g.fillStyle = color; g.fillRect(x, y, a, b); },
      e: (cx, cy, rx, ry, color) => { for(let y = Math.floor(-ry); y <= ry; y++) for(let x = Math.floor(-rx); x <= rx; x++) if((x / (rx + 0.3)) ** 2 + (y / (ry + 0.3)) ** 2 <= 1) dot(cx + x, cy + y, color); },
      l: (x0, y0, x1, y1, color, t = 1) => { const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); g.fillStyle = color; for(let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n - (t - 1) / 2), Math.round(y0 + (y1 - y0) * i / n - (t - 1) / 2), t, t); },
      d: (color, ...list) => list.forEach(([x, y]) => dot(x, y, color))
    };
    paint(p);
    if(ink){ // 塗った所のすぐ外側を1ドットの線で囲む
      const at = g.getImageData(0, 0, w, h).data, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && at[(y * w + x) * 4 + 3] > 0;
      for(let y = 0; y < h; y++) for(let x = 0; x < w; x++) if(!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) dot(x, y, ink);
    }
    return c;
  }
  const SKIN = '#ffd0a0', BLUSH = '#ff9a86';
  const draw = {
    // 空飛ぶおばちゃん。パーマ、ヒョウ柄、買い物袋からネギ
    obachan: [46, 32, (p) => {
      p.l(3, 17, 11, 17, SKIN, 3); p.l(3, 21, 11, 20, SKIN, 3); p.r(1, 14, 3, 4, '#e83a5a'); p.r(1, 19, 3, 4, '#e83a5a');
      p.e(12, 18, 4, 5, '#7a3fb0'); p.e(20, 17, 8, 5, '#f2b23c');
      p.d('#7a4310', [14, 14], [17, 16], [20, 13], [23, 16], [19, 19], [15, 20], [25, 19], [22, 21], [26, 14], [17, 13], [16, 18], [24, 13]);
      p.r(24, 23, 9, 7, '#fff'); p.r(24, 25, 9, 2, '#ff5a7a'); p.l(30, 22, 36, 18, '#f4ffe8', 2); p.l(36, 18, 40, 15, '#38b24a', 2); p.l(36, 18, 41, 19, '#38b24a');
      p.l(25, 17, 41, 12, SKIN, 3); p.r(40, 10, 4, 4, SKIN);
      p.e(31, 9, 6, 5, SKIN);
      for(const [x, y, r] of [[25, 9, 3], [25, 5, 3], [29, 3, 3], [33, 3, 2.5], [36, 5, 1.5], [26, 12, 2]]) p.e(x, y, r, r, '#a04ac8');
      p.d('#d590f0', [25, 3], [29, 1], [33, 1], [23, 8]);
      p.d(INK, [32, 8], [33, 8], [36, 8], [31, 7], [32, 7], [33, 7], [34, 8], [35, 7], [36, 7]); p.d(BLUSH, [31, 11], [30, 11]); p.r(33, 11, 4, 2, '#e0243e'); p.d('#fff', [34, 11], [35, 11]); p.d('#ffe14a', [28, 12], [28, 13]);
    }],
    // 宇宙人の円盤
    ufo: [30, 24, (p) => {
      p.e(14, 9, 8, 7, '#a8ecff'); p.e(14, 10, 5, 5, '#6fdc4a'); p.e(12, 10, 1, 2, INK); p.e(17, 10, 1, 2, INK); p.r(13, 14, 3, 1, '#1f6a1c'); p.l(14, 5, 14, 2, '#6fdc4a'); p.r(13, 1, 3, 2, '#ffe14a'); p.d('#fff', [9, 5], [9, 6], [10, 4]);
      p.e(14, 16, 13, 4, '#c9cede'); p.r(3, 15, 23, 1, '#fff'); p.e(14, 19, 8, 2, '#7f86a8'); for(const [i, x] of [5, 11, 17, 23].entries()) p.r(x - 1, 17, 2, 2, i % 2 ? '#ff4a4a' : '#ffe14a');
    }],
    // 出前のにいちゃん。ねじり鉢巻きに岡持ち
    demae: [30, 28, (p) => {
      p.l(12, 19, 6, 24, '#2f5fc0', 3); p.l(15, 19, 21, 23, '#2f5fc0', 3); p.r(3, 24, 4, 2, '#fff'); p.r(21, 23, 4, 2, '#fff');
      p.r(9, 11, 9, 9, '#fff'); p.r(9, 11, 9, 2, '#2f5fc0'); p.r(12, 14, 3, 3, '#e83a3a');
      p.l(10, 13, 4, 16, SKIN, 2); p.l(17, 13, 22, 12, SKIN, 2);
      p.r(19, 12, 9, 9, '#d3d8e2'); p.r(19, 15, 9, 1, '#8f97ab'); p.r(19, 18, 9, 1, '#8f97ab'); p.l(21, 10, 26, 10, '#8f97ab');
      p.e(14, 6, 5, 5, SKIN); p.e(13, 2, 4, 1.5, '#2a2026'); p.r(9, 3, 10, 2, '#fff'); p.r(12, 3, 2, 2, '#e83a3a'); p.l(8, 4, 5, 2, '#fff'); p.l(8, 5, 5, 6, '#fff'); p.d(INK, [15, 6], [15, 7], [18, 6], [18, 7]); p.r(15, 9, 3, 1, '#c0392b'); p.d(BLUSH, [13, 8]);
    }],
    // ビリビリ床のおっちゃん。ヘルメットに口ひげ
    occhan: [28, 30, (p) => {
      p.r(8, 23, 4, 4, '#2f4f9a'); p.r(15, 23, 4, 4, '#2f4f9a'); p.r(6, 26, 6, 2, '#6a3a1c'); p.r(15, 26, 6, 2, '#6a3a1c');
      p.r(7, 16, 13, 8, '#3f74d8'); p.r(12, 16, 3, 4, '#fff'); p.l(7, 17, 3, 21, '#3f74d8', 3); p.l(19, 17, 23, 21, '#3f74d8', 3); p.r(2, 21, 3, 3, SKIN); p.r(22, 21, 3, 3, SKIN);
      p.e(13, 10, 7, 6, SKIN); p.e(13, 5, 7, 4, '#ffd52e'); p.r(4, 6, 19, 2, '#ffd52e'); p.r(12, 2, 3, 4, '#1f9a48'); p.r(11, 3, 5, 2, '#1f9a48');
      p.r(9, 9, 2, 3, INK); p.r(16, 9, 2, 3, INK); p.e(13, 12, 1.5, 1, '#f09a78'); p.r(9, 13, 9, 2, '#4a2c1c'); p.d(BLUSH, [7, 12], [8, 12], [19, 12], [18, 12]);
    }],
    // 成金おじさん。シルクハットに金歯、手には札束
    narikin: [42, 40, (p) => {
      p.e(18, 34, 14, 9, '#2c2440'); p.r(14, 26, 9, 13, '#fff'); p.r(17, 28, 3, 11, '#c0213a'); p.r(13, 25, 5, 4, '#ffcf2e'); p.r(19, 25, 5, 4, '#ffcf2e'); p.d('#ffcf2e', [18, 31], [18, 34]);
      p.e(18, 17, 10, 9, SKIN); p.r(10, 1, 17, 9, '#2c2440'); p.r(10, 7, 17, 2, '#e8b020'); p.r(5, 10, 27, 2, '#2c2440');
      p.r(12, 14, 3, 3, INK); p.r(21, 14, 3, 3, INK); p.d('#fff', [13, 14], [22, 14]); for(const [x, y] of [[20, 12], [21, 12], [22, 12], [23, 12], [24, 12], [19, 13], [25, 13], [19, 17], [25, 17], [20, 18], [24, 18], [21, 18], [22, 18], [23, 18], [25, 14], [25, 15], [25, 16], [19, 14], [19, 15], [19, 16]]) p.d('#ffcf2e', [x, y]);
      p.l(17, 19, 9, 21, '#4a2c1c', 2); p.l(18, 19, 27, 21, '#4a2c1c', 2); p.d('#4a2c1c', [7, 20], [29, 20]); p.r(14, 22, 9, 3, '#8a1020'); p.r(15, 22, 2, 2, '#ffe14a'); p.r(18, 22, 2, 2, '#fff'); p.r(21, 22, 1, 2, '#ffe14a'); p.e(10, 19, 1, 1, BLUSH); p.e(26, 19, 1, 1, BLUSH);
      for(let i = 0; i < 4; i++){ p.l(33, 34, 30 + i * 3, 21 + Math.abs(i - 1.5), i % 2 ? '#e6d79a' : '#cdb970', 4); } p.r(31, 32, 5, 5, SKIN); p.d('#ff4a4a', [33, 34]);
    }],
    // 相手3人と自分の顔
    banto: [22, 22, (p) => { p.e(10, 11, 7, 8, SKIN); p.e(10, 4, 6, 2, '#d8d8d8'); p.r(3, 6, 2, 5, '#d8d8d8'); p.r(16, 6, 2, 5, '#d8d8d8'); p.r(5, 9, 4, 4, '#fff'); p.r(12, 9, 4, 4, '#fff'); p.r(9, 10, 3, 1, INK); p.r(6, 10, 2, 2, INK); p.r(13, 10, 2, 2, INK); p.r(8, 16, 5, 1, '#a0402c'); p.r(5, 7, 4, 1, '#888'); p.r(12, 7, 4, 1, '#888'); }],
    shacho: [22, 22, (p) => { p.e(10, 11, 8, 8, '#f5bd8a'); p.e(10, 4, 8, 3, '#2a2026'); p.r(2, 4, 2, 7, '#2a2026'); p.r(17, 4, 2, 7, '#2a2026'); p.l(5, 3, 12, 2, '#6a6078'); p.r(5, 8, 4, 2, '#2a2026'); p.r(12, 8, 4, 2, '#2a2026'); p.r(6, 11, 2, 2, INK); p.r(13, 11, 2, 2, INK); p.r(6, 16, 9, 2, '#8a1020'); p.r(8, 16, 2, 1, '#ffe14a'); p.r(11, 16, 2, 1, '#fff'); }],
    madam: [24, 24, (p) => { for(const [x, y, r] of [[5, 6, 4], [11, 4, 4], [17, 6, 4], [4, 12, 3], [18, 12, 3]]) p.e(x, y, r, r, '#f0c040'); p.e(11, 12, 6, 7, '#ffdcb8'); p.r(6, 10, 4, 1, '#5a3aa8'); p.r(13, 10, 4, 1, '#5a3aa8'); p.r(7, 11, 2, 2, INK); p.r(14, 11, 2, 2, INK); p.r(9, 16, 5, 2, '#e0243e'); p.e(4, 17, 1.5, 2, '#5ff0ff'); p.e(18, 17, 1.5, 2, '#5ff0ff'); p.d(BLUSH, [7, 15], [6, 14], [16, 14], [15, 15]); p.d('#5a2a10', [14, 17]); }],
    jibun: [22, 22, (p) => { p.e(10, 12, 7, 7, SKIN); p.e(10, 6, 8, 4, '#3f9ae8'); p.r(2, 7, 18, 2, '#1f5fb0'); p.r(8, 4, 5, 3, '#fff'); p.r(6, 11, 2, 3, INK); p.r(13, 11, 2, 3, INK); p.r(7, 16, 7, 1, '#a0402c'); p.d('#a0402c', [6, 15], [14, 15]); p.d(BLUSH, [5, 14], [15, 14]); }],
    // 小物
    ramen: [22, 17, (p) => { p.e(10, 6, 9, 3, '#f6c04a'); p.l(3, 6, 17, 5, '#ffe89a'); p.l(4, 7, 16, 7, '#ffe89a'); p.e(7, 5, 2, 1.5, '#fff'); p.d('#ff5a9a', [7, 5]); p.r(12, 3, 4, 3, '#2a5a34'); p.r(1, 8, 19, 2, '#fff'); p.r(2, 10, 17, 2, '#e0243e'); p.r(4, 12, 13, 2, '#fff'); p.r(7, 14, 7, 1, '#fff'); p.d('#fff', [4, 10], [8, 10], [12, 10], [16, 10], [5, 11], [9, 11], [13, 11], [17, 11]); }],
    kusuri: [20, 18, (p) => { p.r(6, 1, 7, 3, '#c9cede'); p.r(1, 4, 17, 12, '#fff'); p.r(8, 6, 3, 8, '#e0243e'); p.r(5, 9, 9, 2, '#e0243e'); }],
    inseki: [26, 26, (p) => { p.e(12, 12, 8, 8, '#ff7a2f'); for(let i = 0; i < 8; i++) p.e(12 + 8 * Math.cos(i * .785), 12 + 8 * Math.sin(i * .785), 2, 2, '#ff7a2f'); p.e(9, 9, 2, 2, '#ffb27a'); p.e(15, 14, 2.5, 2.5, '#b8440f'); p.e(9, 16, 1.5, 1.5, '#b8440f'); p.e(15, 7, 1, 1, '#b8440f'); }, '#ffe3cf'],
    rocket: [30, 18, (p) => { p.r(1, 6, 4, 5, '#ffe14a'); p.r(0, 7, 2, 3, '#fff'); p.r(4, 2, 5, 13, '#b8240f'); p.e(14, 8, 10, 5, '#ff7a2f'); p.e(23, 8, 4, 3, '#fff'); p.e(15, 8, 2.5, 2.5, '#5ff0ff'); }, '#ffe3cf'],
    bakudan: [26, 26, (p) => { p.e(12, 14, 9, 9, '#e8501a'); p.e(9, 10, 2, 2, '#ffd0a8'); p.r(10, 3, 5, 4, '#ffb27a'); p.l(13, 3, 17, 1, '#fff'); p.d('#ffe14a', [18, 1], [19, 2], [19, 0]); p.r(8, 13, 3, 2, INK); p.r(14, 13, 3, 2, INK); p.r(9, 18, 7, 1, INK); }, '#ffe3cf'],
    eisei: [28, 16, (p) => { p.r(1, 4, 7, 7, '#3f74d8'); p.r(18, 4, 7, 7, '#3f74d8'); p.l(1, 7, 25, 7, '#fff'); p.r(4, 4, 1, 7, '#fff'); p.r(21, 4, 1, 7, '#fff'); p.r(9, 3, 8, 9, '#ffcf2e'); p.r(10, 4, 2, 3, '#fff6c0'); p.r(12, 1, 2, 2, '#ff4a4a'); }],
    denchi: [18, 24, (p) => { p.r(6, 1, 5, 2, '#c9cede'); p.r(2, 3, 13, 6, '#e8902a'); p.r(2, 9, 13, 13, '#2a2030'); p.r(3, 3, 2, 19, 'rgba(255,255,255,.35)'); p.r(8, 4, 1, 4, '#fff'); p.r(6, 5, 5, 1, '#fff'); }, '#fff'],
    chikyu: [58, 58, (p) => { p.e(28, 28, 26, 26, '#2f86e8'); p.e(18, 16, 8, 5, '#48c04a'); p.e(14, 21, 5, 5, '#48c04a'); p.e(40, 20, 7, 8, '#48c04a'); p.e(37, 44, 10, 4, '#48c04a'); p.e(14, 42, 5, 4, '#48c04a'); p.e(28, 4, 10, 2, '#fff'); p.r(19, 25, 4, 7, INK); p.r(33, 25, 4, 7, INK); p.d('#fff', [20, 26], [34, 26], [20, 27], [34, 27]); p.e(28, 37, 5, 3, '#8a1020'); p.r(25, 35, 7, 1, '#fff'); p.e(15, 34, 2.5, 1.5, BLUSH); p.e(41, 34, 2.5, 1.5, BLUSH); }]
  };
  const art = {};
  for(const [name, [w, h, paint, ink]] of Object.entries(draw)) Object.defineProperty(art, name, { enumerable: true, configurable: true, get(){ const c = make(w, h, paint, ink); Object.defineProperty(art, name, { value: c, enumerable: true }); return c; } });
  const url = (name) => art[name].toDataURL();
  /* 真ん中を (x, y) に合わせて置く。size は1ドットの大きさ */
  function put(g, name, x, y, size = 1.5, turn = 0, flipY = 1){
    const c = art[name]; g.save(); g.imageSmoothingEnabled = false; g.translate(x, y); if(turn) g.rotate(turn); g.scale(size, size * flipY); g.drawImage(c, -c.width / 2, -c.height / 2); g.restore();
  }
  function text(g, t, x, y, size, color = '#fff', align = 'left', edge = INK){
    g.font = `${size}px ${FONT}`; g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = Math.max(3, size / 4); g.strokeStyle = edge; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y);
  }
  const image = (name, scale = 3, cls = 'hero') => `<img class="${cls}" src="${url(name)}" width="${art[name].width * scale}" height="${art[name].height * scale}" alt="" />`;
  return { make, art, url, put, text, image, FONT, INK };
})();
