// node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../core.js'), C = K.CONFIG;
const empty = { gates: [], winds: [], dead: false, lastX: 1e9, next(){} };
const sim = (gates = [], extra = {}) => Object.assign(K.createSim(1, { ...empty, winds: extra.winds || [], gates: gates.map((g) => ({ open: 176, y: 320, state: 'ahead', ...g })) }), extra.set);
// 機体を y に固定して n きざみ進める
const glide = (s, n, y = 320) => { for(let i = 0; i < n && !s.over; i++){ s.q.y = y; s.q.vy = -C.gravity / 60; K.step(s); } return s; };
const hold = (ticks) => { const s = sim(); K.step(s, ['press']); for(let i = 1; i < ticks; i++) K.step(s); K.step(s, ['release']); return s.events.find((e) => e.type === 'release'); };
const at = (n) => K.distanceAt(n) - 0.5;

test('T01 初期値', () => { const s = K.createSim(3); assert.deepEqual([s.hp, s.score, s.q.y, s.q.vy], [3, 0, 320, 0]); assert.deepEqual(s.course.gates.slice(0, 3).map((g) => [g.x, g.y, g.open]), [[330, 320, 176], [580, 300, 176], [830, 340, 176]]); });
test('T02 T03 T04 溜めた時間と上昇速度', () => {
  const s = sim(); K.step(s, ['press', 'release']); assert.equal(s.events.find((e) => e.type === 'release').vy, -170);
  assert.ok(Math.abs(hold(14).vy + 245) <= 150 / 27); assert.equal(hold(27).vy, -320); assert.equal(hold(54).vy, -320);
});
test('T06 離した直後0.12秒の押下は無効で、離すまで無効のまま', () => {
  const s = sim(); K.step(s, ['press', 'release']); for(let i = 0; i < 5; i++) K.step(s); K.step(s, ['press']); assert.equal(s.q.held, null);
  for(let i = 0; i < 10; i++) K.step(s); K.step(s, ['release']); assert.equal(s.events.length, 0); K.step(s, ['press']); assert.notEqual(s.q.held, null);
});
test('T07 T08 判定の境目', () => {
  const g = { y: 300, open: 96 }; assert.equal(K.judge(g, 337), 'good'); assert.equal(K.judge(g, 263), 'good'); assert.equal(K.judge(g, 338), 'miss'); assert.equal(K.judge(g, 262), 'miss'); assert.equal(K.judge(g, 318), 'perfect'); assert.equal(K.judge(g, 318.1), 'good');
});
test('T09 門をまたいだ1回だけ判定', () => { const s = glide(sim([{ x: at(20) }]), 60); assert.deepEqual([s.passed, s.delivered], [1, 1]); });
test('T10 T11 T12 得点とコンボと回復', () => {
  const five = [10, 20, 30, 40, 50].map((n) => ({ x: at(n) }));
  assert.deepEqual([glide(sim(five), 35)].map((s) => [s.score, s.combo])[0], [525, 3]);
  const s = glide(sim(five, { set: { hp: 2 } }), 60); assert.deepEqual([s.hp, s.score, s.combo], [3, 1000, 5]);
  const m = glide(sim([{ x: at(10), y: 350 }, { x: at(20), y: 100 }]), 30); assert.deepEqual([m.score, m.combo, m.hp], [100, 0, 2]);
});
test('T13 境界に居続けても1回だけ。離れて0.5秒後なら再び減る', () => {
  const s = sim(); for(let i = 0; i < 300; i++) K.step(s); assert.deepEqual([s.hp, s.q.y, s.q.vy], [2, 549, 0]);
  K.step(s, ['press', 'release']); while(s.q.y < 548.9 || s.q.vy < 0) K.step(s); for(let i = 0; i < 5; i++) K.step(s); assert.equal(s.hp, 1);
});
test('T14 T15 境界とミスが同時でも1だけ。0なら終わって動かない', () => {
  const s = sim([{ x: at(1), y: 200 }], { set: { hp: 1, combo: 4 } }); s.q.y = 548; s.q.vy = 200; K.step(s);
  assert.deepEqual([s.hp, s.combo, s.over, s.causes.length], [0, 0, true, 2]); const x = s.x; K.step(s, ['press']); assert.equal(s.x, x);
  const p = sim([{ x: at(1), y: 545 }]); p.q.y = 548; p.q.vy = 200; K.step(p); assert.deepEqual([p.hp, p.combo, p.score], [2, 0, 100]);
});
test('T25 取り消しでは飛ばない', () => { const s = sim(); K.step(s, ['press']); for(let i = 0; i < 9; i++) K.step(s); K.step(s, ['cancel']); assert.equal(s.q.held, null); K.step(s, ['release']); assert.equal(s.events.length, 0); });
test('T26 風', () => { for(const power of [-200, -120, 120, 200]){ const a = sim(), b = sim([], { winds: [{ x: 0, width: 150, power }] }); a.q.vy = b.q.vy = -200; for(let i = 0; i < 6; i++){ K.step(a); K.step(b); } assert.ok(Math.abs(b.q.vy - a.q.vy - power * 0.1) < 1e-9); } });
test('T18 表示の速さが違っても同じ', () => {
  const play = (fps, seed) => { const s = K.createSim(seed), log = []; let f = 0; while(!s.over && s.tick < 1800){ f++; if(fps === 120) s.course.work(); const goal = Math.floor(f * 60 / fps + 1e-9); while(s.tick < goal && !s.over){ const n = (s.tick + seed) % 43; K.step(s, n === 0 ? ['press'] : n === 9 ? ['release'] : []); log.push(...s.events.map((e) => e.type)); } } return JSON.stringify([s.score, s.q, s.tick, log, s.course.gates.filter((g) => g.x > s.x && g.x < s.x + 600)]); };
  for(let seed = 0; seed < 4; seed++){ const a = play(60, seed); assert.equal(play(30, seed), a); assert.equal(play(120, seed), a); }
});
test('T23 速度は200まで', () => { assert.deepEqual([0, 14.9, 17.5, 20, 60, 100, 125, 420].map((t) => K.speedAt(t * 60)), [120, 120, 132.5, 145, 165, 185, 200, 200]); });
