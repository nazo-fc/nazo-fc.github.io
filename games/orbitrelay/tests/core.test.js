// node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const O = require('../core.js'), C = O.CONFIG;
const quiet = (seed = 1) => Object.assign(O.createSim(seed), { nextHazard: 1e9, nextPickup: 1e9 });
const run = (s, n, press = () => false) => { for(let i = 0; i < n; i++) O.step(s, press(i)); return s; };
const ahead = (s, n) => O.thetaAt(s.tick + n, s.practice);
const hazard = (s, extra = {}) => ({ id: 9, type: 'H01', lane: s.lane, angle: ahead(s, 30), speed: 0, born: 0, active: 0, end: 1e9, ...extra });
const pick = (s, type = 'C01') => { s.pickups.push({ id: 8, type, lane: s.lane, angle: ahead(s, 1), born: s.tick, end: s.tick + 400 }); O.step(s); };

test('T01 1秒で85度', () => { const s = run(quiet(), 60); assert.ok(Math.abs(O.thetaAt(s.tick, null) - 270 - 85) < 1); assert.equal(s.lane, 0); });
test('T02 0.18秒で外の軌道へ着き、角度は進む', () => { const s = quiet(); O.step(s, true); const a = O.thetaAt(s.tick, null); run(s, 10); assert.equal(O.radiusAt(s.lane, s.switched, s.tick), 126); assert.ok(O.thetaAt(s.tick, null) > a); });
test('T03 0.1秒おきの3連打は1回だけ', () => { const s = run(quiet(), 60, (i) => i === 0 || i === 6 || i === 12); assert.equal(s.switches, 1); assert.equal(run(quiet(), 60, (i) => i === 0 || i === 18).switches, 2); });
test('T05 予告中は当たらない', () => { const s = quiet(); s.hazards.push(hazard(s, { active: 200 })); run(s, 100); assert.equal(s.hp, 3); });
test('T06 T07 同時に触れても1だけ。保護中は減らず、別の脅威は残る', () => {
  const s = quiet(); s.combo = 5; s.lastPick = 0; s.gauge = 15; s.hazards.push(hazard(s), hazard(s), hazard(s, { angle: ahead(s, 60) })); run(s, 80);
  assert.deepEqual([s.hp, s.combo, s.gauge, s.hazards.length], [2, 0, 0, 2]);
});
test('T08 最後の被弾と回収が同時なら、終了して回収点なし', () => {
  const s = quiet(); s.hp = 1; s.hazards.push(hazard(s, { angle: ahead(s, 1) })); pick(s); assert.ok(s.over); assert.deepEqual([s.score, s.collected], [0, 0]);
  const t = s.tick; run(s, 50, () => true); assert.equal(s.tick, t);
});
test('T09 通常4回で420、7回目が高出力なら280', () => {
  const s = quiet(); for(let i = 0; i < 4; i++) pick(s); assert.equal(s.score, 420);
  pick(s); pick(s); const b = s.score; pick(s, 'C02'); assert.equal(s.score - b, 280);
});
test('T10 6.0秒でコンボが切れる', () => { const s = quiet(); pick(s); run(s, 359); assert.equal(s.combo, 1); run(s, 1); assert.equal(s.combo, 0); });
test('T11 ゲージ90から高出力で修復、残り10、耐久+1', () => {
  const s = quiet(); s.gauge = 90; s.hp = 2; pick(s, 'C02'); assert.deepEqual([s.gauge, s.hp, s.score], [10, 3, 700]);
  s.gauge = 90; pick(s, 'C02'); assert.equal(s.hp, 3);
});
test('すり抜けない（正面衝突・最高速）', () => {
  for(let off = 0; off < 1; off += 0.1){ const s = quiet(); s.tick = 8000; s.hazards.push(hazard(s, { type: 'H02', speed: 50, active: 8000, angle: ahead(s, 40) + off * 3 })); run(s, 80); assert.equal(s.hp, 2); }
});
test('T15 表示の速さが違っても、同じ種と入力なら同じ', () => {
  const play = (fps, seed) => { const s = O.createSim(seed), log = []; let f = 0, press = false; while(!s.over && s.tick < 7200){ f++; const goal = Math.floor(f * 60 / fps + 1e-9); while(s.tick < goal && !s.over){ press = (s.tick * 7919 + seed) % 97 === 0; O.step(s, press); log.push(...s.events.map((e) => e.type + e.tick)); } } return JSON.stringify([s.score, s.tick, log]); };
  for(let seed = 0; seed < 15; seed++){ assert.equal(play(30, seed), play(60, seed)); assert.equal(play(120, seed), play(60, seed)); }
});
test('区間の表と最初の5秒', () => {
  assert.deepEqual([0, 26, 27, 60, 100, 200].map((t) => O.speedAt(t * 60, null)), [85, 92.5, 100, 115, 130, 145]);
  for(let seed = 0; seed < 50; seed++){ const s = O.createSim(seed); while(s.tick < 299){ O.step(s); assert.equal(s.hazards.length, 0); } }
});
