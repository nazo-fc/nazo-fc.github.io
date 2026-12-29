// node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../core.js'), C = S.CONFIG;
// 決めた盤面で1波を遊ぶ。plan は [時刻, 方向] の一覧
function stage(waves){
  const g = S.createGame(1); let i = 0;
  const set = () => { if(i < waves.length) Object.assign(g.current, { data: null, risk: false, ...waves[i++] }); };
  set(); g.next = () => { const w = g.wave; while(!g.over && g.wave === w) S.advance(g, g.t + 1); set(); };
  return g;
}
const tap = (g, dir) => { S.press(g, dir); S.release(g, dir); };
const wait = (g, ms) => S.advance(g, g.t + ms);

test('T01 初期状態', () => { const g = S.createGame(5); assert.deepEqual([g.pos, g.hp, g.score, g.wave], [7, 3, 0, 1]); });
test('T02 T03 1マス120ms、端から出ない', () => {
  const g = S.createGame(5); tap(g, 'right'); wait(g, 119); assert.equal(g.pos, 7); wait(g, 1); assert.equal(g.pos, 8);
  tap(g, 'right'); wait(g, 120); tap(g, 'right'); wait(g, 120); assert.equal(g.pos, 9); assert.equal(g.move, null);
});
test('T04 T05 T06 T07 安全なら+10、危険なら-1で得点なし。余韻では減らない', () => {
  const g = stage([{ mask: [0] }, { mask: [7] }, { mask: [8] }]);
  g.next(); assert.deepEqual([g.score, g.hp], [10, 3]);
  g.next(); assert.deepEqual([g.score, g.hp, g.waves], [10, 2, 2]);
  wait(g, 1500); assert.equal(g.phase, 'active'); tap(g, 'right'); wait(g, 199); assert.equal(g.pos, 8); g.next(); assert.equal(g.hp, 2);
});
test('T08 T09 放電と同時に着いたら移動先で判定', () => {
  const a = stage([{ mask: [7] }]); wait(a, 1380); tap(a, 'right'); a.next(); assert.equal(a.hp, 3);
  const b = stage([{ mask: [7] }]); wait(b, 1381); tap(b, 'right'); b.next(); assert.equal(b.hp, 2);
});
test('T10 T11 T12 回収の得点。同時着でも回収。被弾したら破棄', () => {
  const a = stage([{ mask: [0], data: 8 }]); wait(a, 1380); tap(a, 'right'); a.next(); assert.deepEqual([a.score, a.combo], [30, 1]);
  const b = stage([{ mask: [8], data: 8, risk: true }]); tap(b, 'right'); wait(b, 120); tap(b, 'left'); b.next(); assert.equal(b.score, 50);
  const c = stage([{ mask: [8], data: 8, risk: true }]); tap(c, 'right'); c.next(); assert.deepEqual([c.score, c.combo, c.hp], [0, 0, 2]);
});
test('T13 4回連続で130点。逃すと連鎖0', () => {
  const g = stage([8, 7, 8, 7].map((data) => ({ mask: [0], data })).concat({ mask: [0] }));
  for(let i = 0; i < 4; i++){ tap(g, i % 2 ? 'left' : 'right'); g.next(); }
  assert.deepEqual([g.score, g.combo], [130, 4]); g.next(); assert.deepEqual([g.score, g.combo], [140, 0]);
});
test('T14 耐久0で凍結', () => {
  const g = stage([{ mask: [7] }, { mask: [7] }, { mask: [7] }]); g.next(); g.next(); g.next();
  assert.ok(g.over); const { t, score } = g; S.press(g, 'left'); S.advance(g, t + 9999); assert.deepEqual([g.t, g.score, g.pos], [t, score, 7]);
});
function play(seed, fps, ms){ // 同じ時刻に同じ入力を入れ、画面更新の細かさだけ変える
  const g = S.createGame(seed), r = new (require('../../common/random.js'))(seed), inputs = [];
  for(let t = 0; t < ms; t += r.int(40, 400)) inputs.push([t, r.pick(['press', 'release']), r.pick(Object.keys(S.DIRS))]);
  let frame = 0, i = 0;
  while(!g.over && g.t < ms){
    const now = ++frame * 1000 / fps;
    while(i < inputs.length && inputs[i][0] <= now){ S.advance(g, inputs[i][0]); S[inputs[i][1]](g, inputs[i][2]); i++; }
    S.advance(g, now);
  }
  return JSON.stringify([g.score, g.hp, g.waves, g.events]);
}
test('T20 T27 表示30/60/120回毎秒、0.7秒に1回のコマ落ちでも結果が同じ', () => {
  for(let seed = 1; seed <= 40; seed++) for(const fps of [30, 60, 1.4]) assert.equal(play(seed, fps, 60000), play(seed, 120, 60000));
});
// T21 T22: 生成側の式を使わず、1マスずつ実際に歩かせて確かめる
function walk(from, ms){ // ms 以内に着けるマスと歩数
  const seen = new Map([[from, 0]]), list = [from];
  for(const c of list) for(const d of Object.keys(S.DIRS)){ const n = S.neighbor(c, d); if(n !== null && !seen.has(n) && (seen.get(c) + 1) * C.moveMs <= ms){ seen.set(n, seen.get(c) + 1); list.push(n); } }
  return seen;
}
test('T21 T22 各難易度2000波：安全マスに必ず行け、回収後も逃げられる', () => {
  let r = new (require('../../common/random.js'))(9); const kinds = {}; let fallback = 0, total = 0;
  for(const [low, high] of [[1, 5], [6, 10], [11, 20], [21, 30], [31, 50], [51, 90]]) for(let i = 0; i < 2000; i++){
    const wave = r.int(low, high), level = S.levelOf(wave), at = r.int(0, 14), moving = r.next() < 0.5;
    const origin = moving ? S.neighbor(at, r.pick(Object.keys(S.DIRS).filter((d) => S.neighbor(at, d) !== null))) : at, remain = moving ? r.int(1, 120) : 0;
    const w = S.createWave({ at, origin, remain }, wave, i), left = level.warning - remain - level.think - C.safetyMs;
    const reach = walk(origin, left), safe = [...reach.keys()].filter((c) => !w.mask.includes(c));
    assert.ok(safe.length >= (wave <= 5 ? 2 : 1)); assert.ok(15 - w.mask.length >= 3);
    if(!w.fallback) assert.ok(w.mask.length >= level.cells[0] && w.mask.length <= level.cells[1]);
    if(w.data !== null){
      assert.ok(w.data !== at && w.data !== origin && reach.has(w.data)); assert.equal(w.risk, w.mask.includes(w.data));
      assert.ok([...walk(w.data, left - reach.get(w.data) * C.moveMs).keys()].some((c) => !w.mask.includes(c)));
    }
    kinds[w.kind] = (kinds[w.kind] || 0) + 1; total++; if(w.fallback) fallback++;
  }
  console.log('形の内訳', JSON.stringify(kinds), '代替', fallback, '/', total);
});
test('T23 生成に全部失敗しても1マスだけの安全な波で続く', () => {
  const w = S.createWave({ at: 7, origin: 8, remain: 60 }, 60, 1, [], 0);
  assert.equal(w.mask.length, 1); assert.ok(![7, 8].includes(w.mask[0])); assert.equal(w.data, null);
});
test('同じ形は3回続かない', () => {
  for(let s = 0; s < 30; s++){ const g = S.createGame(s), keys = []; g.hp = 1e9; while(g.wave < 80){ if(keys.length < g.wave) keys.push(g.current.key); S.advance(g, g.phaseEnd); } for(let i = 2; i < keys.length; i++) assert.ok(!(keys[i] === keys[i - 1] && keys[i] === keys[i - 2])); }
});
test('T24 長押し300ms→120ms、離すと残りの方向に戻り、全部離すと止まる', () => {
  const g = S.createGame(1); g.pos = 0; S.press(g, 'right'); wait(g, 299); assert.equal(g.pos, 1); wait(g, 121); assert.equal(g.pos, 2); wait(g, 120); assert.equal(g.pos, 3);
  S.press(g, 'down'); wait(g, 240); assert.equal(S.rowOf(g.pos), 1); S.release(g, 'down'); S.release(g, 'right'); const p = g.move ? g.move.to : g.pos; wait(g, 1000); assert.equal(g.pos, p);
});
test('予告を読んで逃げる人は長く続く（回避不能なし）', () => {
  for(let s = 0; s < 60; s++){
    const g = S.createGame(s); let seen = 0;
    while(!g.over && g.wave <= 120){
      if(g.wave !== seen){ seen = g.wave; const from = g.pos; S.advance(g, g.t + S.levelOf(g.wave).think);
        let target = null, best = 9; for(const [c, n] of walk(from, 2000)) if(!g.current.mask.includes(c) && n < best){ best = n; target = c; }
        while(g.pos !== target){ const dx = S.colOf(target) - S.colOf(g.pos), dy = S.rowOf(target) - S.rowOf(g.pos); tap(g, dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'); wait(g, 120); } }
      S.advance(g, g.phaseEnd);
    }
    assert.equal(g.hp, 3, `seed ${s} wave ${g.wave}`);
  }
});
