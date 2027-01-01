const test = require('node:test'), assert = require('node:assert'), K = require('../core.js'), C = K.C;
// 次の穴をねらう自動プレイヤー。late は反応の遅れ（きざみ数。その分は先読みする）、blur はねらいのずれ(px)
function play(seed, max, late = 0, blur = 0){
  const s = K.createSim(seed), past = []; let aim = 0, of = 0, rnd = seed + 1; const noise = () => { rnd = rnd * 16807 % 2147483647; return rnd / 2147483647 * 2 - 1; };
  while(!s.over && s.passed < max && s.tick < 60 * 900){ const e = s.needles.find((k) => k.state === 'ahead'); if(e.n !== of){ of = e.n; aim = noise() * blur; } past.push(s.y + s.vy * (0.17 + late / 60) > e.y + aim); K.step(s, past.length > late && past[past.length - 1 - late]); }
  return s;
}
const fake = (y, open = 60) => { const s = K.createSim(1); s.needles = [{ n: 1, x: 2, y, open, state: 'ahead' }, ...s.needles]; K.step(s, false); return s; };
test('押すと上がり、離すと下がる', () => { const s = K.createSim(1); for(let i = 0; i < 20; i++) K.step(s, true); assert(s.y < C.startY); const v = s.vy; for(let i = 0; i < 20; i++) K.step(s, false); assert(s.vy > v); });
test('最初に押すまでは落ちない', () => { const s = K.createSim(1); for(let i = 0; i < 60; i++) K.step(s, false); assert.equal(s.y, C.startY); });
test('穴の中なら通り、まん中は高得点', () => { assert.equal(fake(C.startY).score, 20); assert.equal(fake(C.startY + 20).score, 10); });
test('ふちと、穴の外は失敗', () => { assert.equal(fake(C.startY + 28).cause, '針のふちに当たった'); assert.equal(fake(C.startY + 150).cause, '穴に通らなかった'); });
test('まん中の連続で増え、上限がある', () => { const s = K.createSim(1); let got = []; for(let i = 0; i < 14; i++){ s.needles.unshift({ n: 1, x: s.x + 1, y: s.y, open: 60, state: 'ahead' }); K.step(s, false); got.push(s.events[0].gain); } assert.deepEqual(got.slice(0, 3), [20, 25, 30]); assert.equal(got.at(-1), 70); });
test('天井とたたみで終わる', () => { for(const [held, why] of [[true, '天井にぶつかった'], [false, 'たたみに落ちた']]){ const s = K.createSim(1); s.needles.forEach((e) => { e.x += 5000; }); s.started = true; while(!s.over) K.step(s, held); assert.equal(s.cause, why); } });
test('だんだん速く、穴は小さくなり、限界で止まる', () => { assert(K.speedAt(30) > K.speedAt(10)); assert(K.openAt(30) < K.openAt(10)); assert.equal(K.speedAt(999), C.maxSpeed); assert.equal(K.openAt(999), C.minOpen); });
test('同じ種なら同じ針', () => assert.deepEqual(K.createSim(7).needles, K.createSim(7).needles));
test('どの並びも通り抜けられる（60通り、各150本）', () => { for(let seed = 1; seed <= 60; seed++){ const s = play(seed, 150); assert.equal(s.passed, 150, `種${seed}: ${s.passed}本 ${s.cause}`); } });
if(process.argv.includes('--bot') || process.env.BOT) for(const [late, blur] of [[6, 20], [9, 26], [12, 32]]){ const r = Array.from({ length: 200 }, (_, i) => play(i + 1, 999, late, blur)).sort((a, b) => a.passed - b.passed); console.log(`遅れ${late} ずれ${blur}: 本数 下位${r[20].passed} 中央${r[100].passed} 上位${r[180].passed} 中央の秒数${(r[100].tick / 60).toFixed(0)}`); }
