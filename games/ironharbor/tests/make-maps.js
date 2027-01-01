/* 地図を作って maps.js に書き出す: node tests/make-maps.js
   どの地図も点対称（中心で180度回すと相手側に重なる）。1つしかない中立施設は、先に動く左が有利にならないよう、真ん中より少し右（後手）寄りに置く */
const fs = require('fs'), path = require('path');
const near = (q, r) => [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([a, b]) => [q + a, r + b]);
function build(o){
  const { w, h } = o, t = Array.from({ length: h }, () => Array(w).fill('plain')), facilities = [], units = [];
  const put = (q, r, v) => { t[r][q] = v; t[h - 1 - r][w - 1 - q] = v; };
  for(let r = 0; r < h / 2; r++) for(let q = 0; q < w; q++){ const v = o.ground(q, r, q + (r - (h - 1) / 2) / 2 - (w - 1) / 2, r - (h - 1) / 2); put(q, r, v); }
  for(const [v, ...list] of o.paint) for(const [q, r] of list) put(q, r, v);
  const land = { port: 'harbor' };
  for(const [kind, q, r] of o.base){ facilities.push({ kind, q, r, owner: 0 }, { kind, q: w - 1 - q, r: h - 1 - r, owner: 1 }); put(q, r, land[kind] || 'plain'); }
  for(const [kind, q, r] of o.pair){ facilities.push({ kind, q, r, owner: -1 }, { kind, q: w - 1 - q, r: h - 1 - r, owner: -1 }); put(q, r, land[kind] || 'plain'); }
  for(const [kind, q, r, ground] of o.single){ facilities.push({ kind, q, r, owner: -1 }); t[r][q] = ground || land[kind] || 'plain'; }
  for(const [type, q, r] of o.units) units.push({ type, q, r, side: 0 }, { type, q: w - 1 - q, r: h - 1 - r, side: 1 });
  // 陸に接する水は沿岸、それ以外は外洋
  const wet = (v) => v === 'coast' || v === 'ocean';
  const out = t.map((row, r) => row.map((v, q) => !wet(v) ? v : near(q, r).some(([a, b]) => t[b] && t[b][a] && !wet(t[b][a])) ? 'coast' : 'ocean'));
  return { id: o.id, name: o.name, lead: o.lead, w, h, credits: o.credits, rounds: o.rounds, terrain: out.map((row) => row.join(' ')), facilities, units };
}
const maps = [
  build({ id: 'A', name: '霧の峠', lead: '峠を越えて指令所を落とせ。まずはここから', w: 12, h: 10, credits: 1800, rounds: 18,
    ground: (q, r) => { const s = q + r; return s === 10 ? 'hill' : s === 9 ? (q % 3 === 0 ? 'hill' : 'forest') : (q * 5 + r * 3) % 11 === 0 && s > 4 ? 'forest' : 'plain'; },
    paint: [['mount', [1, 9], [4, 6], [7, 3], [10, 0]], ['road', [3, 7], [8, 2], [3, 6], [7, 2], [7, 1], [3, 5], [3, 4], [6, 1], [5, 1], [4, 1]], ['forest', [2, 8], [5, 5]], ['swamp', [0, 7], [0, 8]]],
    base: [['hq', 1, 1], ['army', 3, 2], ['home', 1, 3], ['plant', 4, 0]], pair: [['home', 6, 3]], single: [['plant', 7, 4]],
    units: [['INF', 2, 3], ['INF', 3, 1], ['REC', 4, 1], ['ARM', 3, 3]] }),
  build({ id: 'B', name: '銀潮海峡', lead: '海峡の運河を押さえ、島の町を奪い合う', w: 16, h: 12, credits: 2600, rounds: 22,
    ground: (q, r, x) => Math.abs(x) <= 3.6 ? 'ocean' : (q * 7 + r * 5) % 9 === 0 ? 'forest' : (q * 3 + r * 7) % 17 === 0 ? 'hill' : 'plain',
    paint: [['road', [5, 5], [6, 5], [7, 5], [4, 5], [3, 5]], ['plain', [9, 1], [10, 1], [9, 2], [10, 2]], ['bridge', [8, 4], [9, 3]], ['forest', [10, 1]], ['hill', [0, 1], [0, 2]]],
    base: [['hq', 1, 5], ['army', 3, 4], ['port', 5, 3], ['home', 3, 2], ['home', 1, 8], ['plant', 1, 3]], pair: [['home', 9, 2]], single: [['port', 8, 5], ['plant', 7, 6, 'harbor']],
    units: [['INF', 4, 4], ['INF', 2, 5], ['ARM', 3, 5], ['ENG', 2, 4], ['PAT', 6, 3]] }),
  build({ id: 'C', name: '三角デルタ', lead: '川に割れた三角州。陸・海・空の総力戦', w: 20, h: 16, credits: 3600, rounds: 28,
    ground: (q, r, x, y) => { // 2本の川と、真ん中を斜めに切る水路で、三角の陸地が2つできる
      if(Math.abs(y) > 6 && Math.abs(x) < 6.2) return 'ocean';
      if(Math.abs(Math.abs(x - 0.25 * y) - 4.6) < 0.75) return 'ocean';
      if(Math.abs(x - 0.25 * y) < 4 && Math.abs(x + 0.42 * y) < 0.55 && Math.abs(y) > 1.6) return 'ocean';
      return (q * 5 + r * 7) % 13 === 0 ? 'forest' : (q * 7 + r * 3) % 19 === 0 ? 'hill' : (q * 3 + r * 11) % 23 === 0 ? 'swamp' : 'plain'; },
    paint: [],
    base: [['hq', 1, 7], ['army', 5, 5], ['air', 2, 9], ['home', 4, 3], ['home', 1, 11], ['plant', 2, 5], ['plant', 3, 7]], pair: [['home', 9, 5], ['plant', 12, 4]], single: [['home', 10, 8], ['army', 11, 7]],
    units: [['INF', 5, 4], ['INF', 3, 8], ['ENG', 4, 6], ['ARM', 4, 4], ['ART', 4, 5], ['AA', 3, 6], ['CAS', 3, 9]], late: true })
];
// C の港と渡し場は、川の形が決まってから置く。橋だと艦艇が川を通れず海が南北に分かれるので、両方が通れる港湾の地形にする
{
  const m = maps[2], g = m.terrain.map((s) => s.split(' ')), W = m.w, H = m.h, wet = (q, r) => g[r] && ['coast', 'ocean'].includes(g[r][q]);
  const set = (q, r, v) => { g[r][q] = v; g[H - 1 - r][W - 1 - q] = v; };
  for(const r of [4, 7, 10]) for(let q = 0, on = false, run = 0; q < W / 2 + 1; q++){ if(wet(q, r) && run < 3){ set(q, r, 'harbor'); on = true; run++; } else if(on) break; }
  const port = (() => { for(let q = 0; q < W; q++) if(!wet(q, 2) && wet(q + 1, 2)) return [q, 2]; })();
  set(port[0], port[1], 'harbor'); m.facilities.push({ kind: 'port', q: port[0], r: port[1], owner: 0 }, { kind: 'port', q: W - 1 - port[0], r: H - 1 - port[1], owner: 1 });
  m.units.push({ type: 'PAT', q: port[0] + 1, r: port[1], side: 0 }, { type: 'PAT', q: W - 2 - port[0], r: H - 1 - port[1], side: 1 });
  m.terrain = g.map((row) => row.join(' '));
}
fs.writeFileSync(path.join(__dirname, '../maps.js'), `/* 作戦の地図と初期配置（JSON）。tests/make-maps.js が作る */\nconst HarborMaps = ${JSON.stringify(maps, null, 1).replace(/\{\n\s+"(kind|type)": ([^\n]+)\n\s+"q": (\d+),\n\s+"r": (\d+),\n\s+"(owner|side)": (-?\d+)\n\s+\}/g, '{ "$1": $2 "q": $3, "r": $4, "$5": $6 }')};\nif(typeof module !== 'undefined') module.exports = HarborMaps;\n`);
const mark = { plain: '.', road: '=', forest: 'f', hill: 'h', swamp: 's', mount: '^', bridge: '#', coast: '~', ocean: ' ', harbor: 'P' };
for(const m of maps){ console.log(m.id, m.name); m.terrain.forEach((row, r) => console.log(' '.repeat(r) + row.split(' ').map((v, q) => { const f = m.facilities.find((e) => e.q === q && e.r === r), u = m.units.find((e) => e.q === q && e.r === r); return f ? { hq: 'H', home: 'o', plant: 'i', army: 'A', air: 'F', port: 'P' }[f.kind] : u ? 'u' : mark[v]; }).join(' '))); }
