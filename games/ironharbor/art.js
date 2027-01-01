/* IRON HARBOR のドット絵。ヘックス1枚は 24×28 ドット、次の列は 24 右、次の行は 21 下で 12 ずれる */
const HarborArt = (() => {
  const INK = Retro.INK, TW = 24, TH = 28, ROW = 21, half = (y) => y < 7 ? Math.round(12 * (y + 0.5) / 7) : y < 21 ? 12 : 12 - Math.round(12 * (y - 21 + 0.5) / 7);
  const shade = { plain: ['#8fd05a', '#84c452'], road: ['#8fd05a', '#84c452'], forest: ['#6fb848', '#65ac40'], hill: ['#c8b45a', '#bca84e'], swamp: ['#7fa070', '#74946a'], mount: ['#a89878', '#9c8c6c'], bridge: ['#58b8e8', '#4cacdc'], coast: ['#68c8f0', '#5cbce4'], ocean: ['#2f7fd0', '#2874c4'], harbor: ['#58b8e8', '#4cacdc'] };
  const noise = (q, r, n) => { const v = Math.sin(q * 127.1 + r * 311.7 + n * 74.7) * 43758.5; return v - Math.floor(v); };
  const deco = {
    plain: (p, k) => { for(let i = 0; i < 3; i++){ const x = 5 + Math.floor(k(i) * 14), y = 7 + Math.floor(k(i + 9) * 13); p.d('#b4e880', [x, y], [x + 1, y - 1]); } },
    forest: (p) => { for(const [x, y] of [[8, 8], [16, 10], [11, 16]]){ p.r(x - 1, y + 3, 2, 3, '#7a4a20'); p.e(x, y, 4, 4, '#1f7a38'); p.e(x - 1, y - 1, 2, 2, '#38a850'); } },
    hill: (p) => { for(const [x, y, r] of [[9, 12, 6], [16, 16, 5]]){ p.e(x, y, r, r - 1, '#e0cc70'); p.r(x - r, y + 1, r * 2 + 1, r - 1, '#a89040'); p.r(x - 2, y - r + 2, 3, 1, '#fff0a0'); } },
    swamp: (p) => { for(const [x, y] of [[8, 10], [15, 17]]) p.e(x, y, 5, 2, '#4a8890'); for(const x of [6, 10, 15, 18]){ p.l(x, 8, x, 14, '#3a6a3a'); p.d('#8a5a30', [x, 7]); } },
    mount: (p) => { for(let y = 0; y < 16; y++) p.r(12 - Math.floor(y * 0.6), 5 + y, Math.floor(y * 1.2) + 1, 1, y < 5 ? '#fff' : '#7a6a58'); p.l(12, 10, 17, 20, '#5a4a40', 2); },
    coast: (p, k) => { for(let i = 0; i < 2; i++){ const x = 4 + Math.floor(k(i) * 11), y = 7 + Math.floor(k(i + 5) * 13); p.r(x, y, 5, 1, '#c8f0ff'); } }, ocean: (p, k) => { const x = 5 + Math.floor(k(1) * 10), y = 8 + Math.floor(k(2) * 11); p.r(x, y, 4, 1, '#68a8e8'); },
    bridge: (p) => { p.r(1, 9, 22, 10, '#c89050'); for(let x = 2; x < 23; x += 4) p.r(x, 9, 1, 10, '#8a5a28'); p.r(1, 8, 22, 2, '#704818'); p.r(1, 18, 22, 2, '#704818'); },
    harbor: (p) => { p.r(3, 7, 18, 7, '#d0d4dc'); p.r(3, 13, 18, 2, '#8a90a0'); p.r(5, 15, 3, 6, '#a0703c'); p.r(16, 15, 3, 6, '#a0703c'); p.r(5, 9, 4, 3, '#e86040'); p.r(11, 9, 4, 3, '#4080d0'); }
  };
  const tiles = new Map();
  function tile(t, q, r){
    const v = ((q * 3 + r * 5) % 4 + 4) % 4, key = t + v; if(tiles.has(key)) return tiles.get(key);
    const c = Retro.make(TW, TH, (p) => { const [a, b] = shade[t]; p.r(0, 0, TW, TH, a); for(let y = 0; y < TH; y += 4) for(let x = (y / 4 % 2) * 4; x < TW; x += 8) p.r(x, y, 4, 2, b); if(deco[t]) deco[t](p, (n) => noise(v, 1, n)); }, null);
    const g = c.getContext('2d'); for(let y = 0; y < TH; y++){ const w = half(y); g.clearRect(0, y, 12 - w, 1); g.clearRect(12 + w, y, 12 - w, 1); }
    tiles.set(key, c); return c;
  }
  const paint = ['#ffb020', '#28c0b0', '#d8dce8'], dark = ['#a85800', '#0c6a68', '#7a8098']; // 琥珀、青緑、中立
  const builds = {
    hq: (p, a, b) => { p.r(3, 9, 15, 10, '#e8e0d0'); p.r(3, 7, 3, 3, '#e8e0d0'); p.r(9, 7, 3, 3, '#e8e0d0'); p.r(15, 7, 3, 3, '#e8e0d0'); p.r(3, 11, 15, 2, a); p.r(8, 14, 5, 5, b); p.l(10, 0, 10, 6, '#5a5060'); p.r(11, 0, 7, 4, a); },
    home: (p, a, b) => { for(const [x, y] of [[2, 7], [11, 10]]){ p.r(x, y + 3, 8, 6, '#fff4dc'); for(let i = 0; i < 4; i++) p.r(x + 3 - i, y + i, 2 + i * 2, 1, a); p.r(x + 3, y + 5, 2, 4, b); } p.r(12, 2, 6, 8, '#d0e0f0'); p.r(12, 1, 6, 2, a); p.d('#4878b8', [13, 5], [16, 5], [13, 7], [16, 7]); },
    plant: (p, a, b) => { p.r(2, 10, 17, 9, '#c0b8b0'); for(const x of [2, 8, 14]) for(let i = 0; i < 4; i++) p.r(x, 10 - i, 5 - i, 1, a); p.r(14, 2, 3, 7, '#a06050'); p.e(16, 1, 2, 1, '#f0f0f0'); p.r(4, 13, 3, 3, '#ffe060'); p.r(9, 13, 3, 3, '#ffe060'); p.r(14, 14, 3, 5, b); },
    army: (p, a, b) => { p.e(10, 11, 9, 7, a); p.r(1, 11, 19, 8, '#d8d0c0'); p.r(4, 12, 13, 7, b); for(let y = 13; y < 19; y += 2) p.r(4, y, 13, 1, '#e8e0d0'); p.d('#fff', [10, 6], [9, 7], [10, 7], [11, 7], [10, 8]); },
    air: (p, a, b) => { p.r(1, 12, 19, 7, '#707480'); for(let x = 2; x < 19; x += 4) p.r(x, 15, 2, 1, '#fff'); p.r(3, 3, 5, 9, '#e8e0d0'); p.r(2, 2, 7, 3, a); p.d('#4878b8', [4, 6], [6, 6]); p.r(11, 6, 8, 2, b); p.r(14, 4, 2, 7, a); },
    port: (p, a, b) => { p.r(1, 15, 19, 4, '#a0703c'); p.r(3, 8, 7, 7, '#e8e0d0'); p.r(2, 6, 9, 3, a); p.l(15, 2, 15, 15, b, 2); p.l(8, 2, 18, 2, b); p.l(10, 2, 10, 6, '#5a5060'); p.r(5, 11, 3, 4, b); }
  };
  const man = (p, a, b, x = 8) => { p.r(x - 2, 12, 2, 3, b); p.r(x + 2, 12, 2, 3, b); p.r(x - 3, 7, 7, 5, a); p.e(x, 4, 3, 3, '#ffd0a0'); p.r(x - 4, 1, 9, 3, a); p.d(INK, [x - 1, 5], [x + 2, 5]); };
  const wheels = (p, ...xs) => xs.forEach((x) => { p.e(x, 13, 2, 2, '#3a3440'); p.d('#c0c0c8', [x, 13]); });
  const track = (p) => { p.r(1, 11, 17, 4, '#3a3440'); for(let x = 2; x < 18; x += 3) p.d('#c0c0c8', [x, 13]); };
  const units = {
    INF: (p, a, b) => { man(p, a, b); p.r(11, 7, 6, 2, '#5a5060'); p.r(12, 9, 1, 2, '#5a5060'); }, ENG: (p, a, b) => { man(p, a, b); p.r(4, 1, 9, 2, '#ffe14a'); p.l(13, 5, 13, 12, '#a0703c'); p.r(11, 3, 5, 3, '#c0c4d0'); },
    REC: (p, a, b) => { p.r(2, 7, 15, 5, a); p.r(5, 3, 7, 4, '#b8e8f8'); p.r(4, 3, 1, 4, b); p.r(12, 5, 4, 2, a); wheels(p, 5, 14); p.r(8, 1, 7, 2, '#5a5060'); }, ARM: (p, a, b) => { track(p); p.r(2, 8, 15, 3, a); p.r(5, 4, 8, 4, b); p.r(6, 3, 6, 2, a); p.r(13, 5, 6, 2, '#5a5060'); },
    ART: (p, a, b) => { track(p); p.r(2, 8, 13, 3, a); p.r(3, 5, 6, 4, b); p.l(8, 7, 17, 1, '#5a5060', 2); }, AA: (p, a, b) => { track(p); p.r(2, 8, 15, 3, a); p.r(5, 5, 7, 4, b); p.l(8, 6, 12, 0, '#5a5060', 2); p.l(12, 6, 16, 1, '#5a5060', 2); },
    INT: (p, a, b) => { p.r(2, 7, 14, 3, a); p.l(15, 8, 18, 8, '#fff'); p.l(4, 2, 10, 8, b, 2); p.l(4, 14, 10, 9, b, 2); p.r(1, 4, 3, 5, a); p.r(11, 6, 3, 2, '#b8e8f8'); p.d('#ff6030', [0, 8]); }, CAS: (p, a, b) => { p.r(2, 7, 14, 4, a); p.r(6, 1, 5, 14, b); p.r(7, 2, 3, 12, a); p.r(1, 3, 3, 6, b); p.r(12, 6, 3, 2, '#b8e8f8'); p.r(16, 4, 1, 9, '#5a5060'); p.r(5, 3, 1, 2, '#ff6030'); p.r(5, 11, 1, 2, '#ff6030'); },
    PAT: (p, a, b) => { p.r(2, 9, 15, 3, a); p.r(4, 12, 11, 2, b); p.r(7, 5, 5, 4, '#f0f0f0'); p.d('#4878b8', [8, 6], [10, 6]); p.l(9, 1, 9, 4, '#5a5060'); p.r(13, 7, 4, 1, '#5a5060'); }, FRG: (p, a, b) => { p.r(0, 9, 19, 3, a); p.r(2, 12, 15, 3, b); p.r(6, 4, 7, 5, '#f0f0f0'); p.r(8, 1, 2, 3, b); p.r(10, 2, 3, 2, a); p.d('#4878b8', [7, 6], [9, 6], [11, 6]); p.l(14, 7, 18, 5, '#5a5060', 2); p.l(4, 7, 0, 5, '#5a5060', 2); }
  };
  const cache = new Map(), once = (key, make) => { if(!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const build = (kind, owner) => once(`b${kind}${owner}`, () => Retro.make(22, 21, (p) => builds[kind](p, paint[owner < 0 ? 2 : owner], dark[owner < 0 ? 2 : owner])));
  const unit = (type, side, flip = side === 1) => once(`u${type}${side}${flip}`, () => { const c = Retro.make(21, 17, (p) => units[type]({ r: (x, y, ...a) => p.r(x + 1, y + 1, ...a), e: (x, y, ...a) => p.e(x + 1, y + 1, ...a), l: (a, b, c, d, ...e) => p.l(a + 1, b + 1, c + 1, d + 1, ...e), d: (k, ...l) => p.d(k, ...l.map(([x, y]) => [x + 1, y + 1])) }, paint[side], dark[side])); if(!flip) return c; const f = document.createElement('canvas'); f.width = c.width; f.height = c.height; const g = f.getContext('2d'); g.scale(-1, 1); g.drawImage(c, -c.width, 0); return f; });
  // 提督。金の肩章と、どや顔
  const admiral = Retro.make(44, 40, (p) => {
    p.e(21, 36, 17, 10, '#20346a'); p.r(17, 26, 9, 13, '#fff'); p.l(21, 27, 21, 39, '#d03040', 3); for(const x of [6, 30]){ p.r(x, 26, 8, 4, '#ffd21a'); for(let i = 0; i < 4; i++) p.r(x + i * 2, 30, 1, 3, '#e89a10'); } p.d('#ffd21a', [13, 34], [13, 37], [29, 34], [29, 37]);
    p.e(21, 18, 10, 9, '#ffd0a0'); p.r(10, 5, 23, 6, '#fff'); p.e(21, 5, 12, 4, '#fff'); p.r(10, 10, 23, 3, '#20346a'); p.r(8, 13, 27, 2, INK); p.r(18, 4, 7, 6, '#ffd21a'); p.r(20, 5, 3, 4, '#20346a');
    p.r(14, 16, 5, 2, INK); p.r(24, 16, 5, 2, INK); p.d('#fff', [15, 16], [25, 16]); p.r(13, 15, 6, 1, '#6a4020'); p.r(24, 15, 6, 1, '#6a4020'); p.d('#ff9a86', [12, 20], [13, 20], [29, 20], [30, 20]); p.l(21, 21, 12, 23, '#6a4020', 2); p.l(21, 21, 30, 23, '#6a4020', 2); p.r(18, 24, 7, 1, '#a03030');
  });
  return { TW, TH, ROW, half, tile, build, unit, admiral, paint, dark };
})();
