// 物理・判定・得点・コースのテスト: node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const P = require('../core.js'), course = require('../course.js'), C = P.CONFIG;

const box = (o) => ({ id: 'x', kind: 'top', amp: 0, phase: 0, w: 60, h: 60, ...o });
const make = (obstacles, beacons = []) => P.createSim({ sections: beacons.length
  ? beacons.map((b, i) => ({ obstacles: i ? [] : obstacles, beacon: { id: `b${i}`, repair: false, ...b } }))
  : [{ obstacles, beacon: { id: 'far', x: 1e9, y: 0, repair: false } }] });
const hover = (s, y = 270) => { s.y = y; s.vy = 0; }; // 高さを固定して横方向だけ試す
const at = (t) => P.distance(t) + C.droneX;

test('T04 反転しても速度は残り、加速の向きだけ変わる', () => {
  const s = make([]);
  for(let i = 0; i < 30; i++) P.step(s);
  const before = s.vy; P.step(s, 1);
  assert.ok(Math.abs(s.vy - (before - C.gravity * P.DT)) < 1e-9);
  assert.ok(s.vy > 0);
  for(let i = 0; i < 200; i++){ P.step(s); assert.ok(Math.abs(s.vy) <= C.maxVy); }
});
test('T05 判定の境界（ちょうど接触、わずかに離れる、角）', () => {
  assert.equal(P.touches(100, 100, 10, 110, 50, 60, 100), true);
  assert.equal(P.touches(100, 100, 10, 110.01, 50, 60, 100), false);
  assert.equal(P.touches(100, 100, 10, 106, 108, 60, 60), true);
  assert.equal(P.touches(100, 100, 10, 108, 108, 60, 60), false);
});
test('T06 最高速でも薄い板をすり抜けない', () => {
  const s = make([box({ x: at(59.5), w: 1, y: 45, h: 450 })]);
  while(s.status === 'playing' && s.n < P.STEPS - 1){ hover(s); P.step(s); }
  assert.equal(s.shield, 1);
});
test('T07 T08 被弾は1回だけ。コンボは0、無敵の後も離れるまで受けない', () => {
  const s = make([box({ x: at(1), w: 1000, y: 200, h: 140 })]);
  s.combo = 4;
  let hits = 0;
  while(s.n < 4 * C.rate){ hover(s); P.step(s); hits += s.events.filter((e) => e.type === 'hit').length; }
  assert.equal(hits, 1); assert.equal(s.shield, 1); assert.equal(s.combo, 0);
});
test('T07 無敵中に別の設備へ触れても減らない', () => {
  const s = make([box({ x: at(1), w: 60, y: 200, h: 140 }), box({ id: 'y', x: at(1.5), w: 60, y: 200, h: 140 })]);
  while(s.n < 3 * C.rate){ hover(s); P.step(s); }
  assert.equal(s.shield, 1);
});
test('T08 上下の境界も、離れて触れ直したときだけ減る', () => {
  const s = make([]);
  for(let i = 0; i < 5 * C.rate; i++) P.step(s);
  assert.equal(s.shield, 1); assert.equal(s.cause, 'boundary'); assert.equal(s.y, C.bottom - C.radius); assert.equal(s.vy, 0);
  P.step(s, 1); for(let i = 0; i < 40; i++) P.step(s);
  P.step(s, 1); while(s.status === 'playing') P.step(s);
  assert.equal(s.status, 'failed'); assert.equal(s.shield, 0);
});
test('T09 二重回収なし。見送りでコンボが切れる', () => {
  const s = make([], [{ x: at(1), y: 270 }, { x: at(2), y: 270 }, { x: at(3), y: 470 }, { x: at(4), y: 270 }]);
  while(s.n < 2.5 * C.rate){ hover(s); P.step(s); }
  assert.deepEqual([s.collected, s.points, s.combo], [2, 200, 2]);
  while(s.n < 3.5 * C.rate){ hover(s); P.step(s); }
  assert.deepEqual([s.collected, s.arrived, s.combo], [2, 3, 0]);
  while(s.n < 5 * C.rate){ hover(s); P.step(s); }
  assert.deepEqual([s.collected, s.arrived, s.combo, s.maxCombo], [3, 4, 1, 2]);
});
test('T10 回復は1、上限2', () => {
  const s = make([], [{ x: at(1), y: 270, repair: true }, { x: at(2), y: 270, repair: true }]);
  s.shield = 1;
  while(s.n < 1.5 * C.rate){ hover(s); P.step(s); }
  assert.equal(s.shield, 2);
  while(s.n < 2.5 * C.rate){ hover(s); P.step(s); }
  assert.equal(s.shield, 2); assert.equal(s.points, 200);
});
test('T11 T12 仕様9章の例は1900点', () => {
  const s = make([], [1, 2, 3, 4, 5].map((t) => ({ x: at(t), y: 270 })));
  while(s.status === 'playing'){ hover(s); if(s.n === 7000) s.shield = 1; P.step(s); }
  assert.equal(s.status, 'complete'); assert.equal(P.timeOf(s), 60); assert.equal(P.scoreOf(s), 1900);
});
test('T13 失敗後は入力も時間も止まる。最後の瞬間の致命傷は失敗が優先', () => {
  const s = make([box({ x: at(60) + 5, y: 45, h: 450 })]);
  s.shield = 1;
  while(s.status === 'playing'){ hover(s); P.step(s); }
  assert.equal(s.status, 'failed'); assert.ok(s.n <= P.STEPS);
  const { n, g } = s; P.step(s, 1); assert.deepEqual([s.n, s.g], [n, g]);
});
test('T18 同じシードは同じ配置。同梱データとも一致し、入力ログで再現できる', () => {
  assert.deepEqual(P.generate(), course);
  assert.notDeepEqual(P.generate(1).sections, course.sections);
  const { flips, got } = P.solve(course), a = P.replay(course, flips), b = P.replay(course, flips);
  assert.equal(a.status, 'complete'); assert.equal(a.collected, got);
  assert.deepEqual([a.y, a.vy, P.scoreOf(a), a.log], [b.y, b.vy, P.scoreOf(b), flips]);
});
test('T20 30fpsでも60fpsでも同じ軌跡と得点', () => {
  const { flips } = P.solve(course);
  const run = (fps) => { // 描画1回ごとに、たまった時間のぶんだけ進める
    const s = P.createSim(course), list = [...flips]; let frames = 0;
    while(s.status === 'playing'){
      frames++;
      while(s.n < Math.floor(frames * C.rate / fps + 1e-9) && s.status === 'playing'){ let f = 0; while(list[0] === s.n){ list.shift(); f++; } P.step(s, f); }
    }
    return [s.n, s.y, P.scoreOf(s)];
  };
  assert.deepEqual(run(30), run(60)); assert.deepEqual(run(144), run(60));
});
test('コースの決まり（寸法・間隔・予告時間・回復の順番・導入時期）', () => {
  let previous = 0;
  course.sections.forEach((s, i) => {
    assert.ok(s.t >= 2.5 && s.t + 0.2 < 60);
    if(i) assert.ok(s.t - previous >= 1.59); previous = s.t;
    assert.equal(s.beacon.repair, i % 3 === 2);
    const fixed = s.obstacles.filter((o) => o.kind === 'top' || o.kind === 'bottom');
    for(const o of s.obstacles){
      const shown = [...Array(6001).keys()].find((k) => P.screenX(o.x, k / 100) <= C.width) / 100;
      const hit = [...Array(6001).keys()].find((k) => P.screenX(o.x, k / 100) <= C.droneX + C.radius) / 100;
      assert.ok(hit - shown >= 1.6, `${o.id} の予告 ${hit - shown}`);
      assert.ok(hit >= 2);
      if(o.kind === 'branch') assert.ok(o.w <= 75 && o.h <= 110 && s.t >= 15);
      else if(o.kind === 'moving') assert.ok(o.amp <= 30 && s.t >= 30);
      else assert.ok(o.w >= 60 && o.w <= 100);
    }
    if(fixed.length === 2) assert.ok(fixed[1].y - fixed[0].y - fixed[0].h >= 126);
  });
});
