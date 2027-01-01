// node --test tests/core.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const K = require('../core.js'), D = K.D, copy = (x) => JSON.parse(JSON.stringify(x));
// 何もない平地の戦場。units は [種類, 側, q, r, 追加]
function field(units = [], change = () => {}, map = 'A'){
  const G = K.newGame(map, 'normal', 5, [false, false]); G.units = []; G.cells.forEach((c) => Object.assign(c, { t: 'plain', f: null, owner: -1, linked: false, cap: 0, capBy: null, lv: 1 }));
  const put = (f, owner, q, r) => Object.assign(K.at(G, q, r), { f, owner, linked: owner >= 0 }); put('hq', 0, 0, 0); put('hq', 1, G.w - 1, G.h - 1); change(G, put);
  const us = units.map(([type, side, q, r, more]) => Object.assign(K.spawn(G, type, side, q, r), more)); return { G, us };
}
const ok = (r) => { assert.equal(r.error, undefined, r.error); return r; };
const same = (G, cmd, why) => { const before = copy(G); assert.match(K.apply(G, cmd).error || '', why); assert.deepEqual(copy(G), before); }; // だめな命令は何も変えない
const pass = (G, n = 1) => { for(let i = 0; i < n; i++) ok(K.apply(G, { type: 'END_TURN' })); };

test('T01 3つの作戦が仕様どおりに始まり、公平で、全部の施設へ歩いて行ける', () => {
  const want = { A: [12, 10, 1800, 18, { INF: 2, REC: 1, ARM: 1 }, { hq: 1, army: 1, home: 1, plant: 1 }, { home: 2, plant: 1 }], B: [16, 12, 2600, 22, { INF: 2, ARM: 1, PAT: 1, ENG: 1 }, { hq: 1, army: 1, port: 1, home: 2, plant: 1 }, { port: 1, home: 2, plant: 1 }],
    C: [20, 16, 3600, 28, { INF: 2, ENG: 1, ARM: 1, ART: 1, AA: 1, PAT: 1, CAS: 1 }, { hq: 1, army: 1, port: 1, air: 1, home: 2, plant: 2 }, { plant: 2, home: 3, army: 1 }] };
  const tally = (list, key) => list.reduce((o, e) => { o[e[key]] = (o[e[key]] || 0) + 1; return o; }, {});
  for(const m of K.MAPS){
    const [w, h, credits, rounds, units, own, free] = want[m.id], G = K.newGame(m.id); assert.equal(K.check(G), null);
    assert.deepEqual([m.w, m.h, m.credits, m.rounds], [w, h, credits, rounds]); assert.equal(G.sides[1].credits, credits);
    for(const s of [0, 1]){ assert.deepEqual(tally(K.army(G, s), 'type'), units); assert.deepEqual(tally(K.facilities(G, s), 'f'), own); }
    assert.deepEqual(tally(K.facilities(G, -1), 'f'), free);
    for(const e of m.units.filter((u) => u.side === 0)) assert.ok(m.units.some((u) => u.side === 1 && u.type === e.type && u.q === w - 1 - e.q && u.r === h - 1 - e.r));
    for(const s of [0, 1]){ // 歩兵で全施設へ
      const hq = K.facilities(G, s).find((c) => c.f === 'hq'), seen = new Set([hq]), q = [hq]; while(q.length) for(const c of K.around(G, q.shift())) if(!seen.has(c) && K.stepCost(c, 'P')){ seen.add(c); q.push(c); }
      assert.ok(G.cells.filter((c) => c.f).every((c) => seen.has(c)), m.id); assert.equal(K.forecast(G, s).net.linked.size, K.facilities(G, s).length); // 最初から全部つながっている
    }
    for(const c of G.cells.filter((e) => e.f && D.facility[e.f].makes)) for(const cat of D.facility[c.f].makes) assert.ok(K.around(G, c).some((e) => K.stepCost(e, cat)), `${m.id} ${c.f}`);
    const sea = G.cells.filter((c) => K.stepCost(c, 'N')); if(sea.length){ const ports = sea.filter((c) => c.f === 'port'), seen = new Set([ports[0]]), q = [ports[0]]; while(q.length) for(const c of K.around(G, q.shift())) if(!seen.has(c) && K.stepCost(c, 'N')){ seen.add(c); q.push(c); } assert.ok(ports.every((c) => seen.has(c)), `${m.id} 海がつながる`); }
  }
});
test('T02 T16 移動: 地形コスト、水と山、味方は通過だけ、敵は通れない', () => {
  const { G, us: [inf, arm, cas, foe, mate] } = field([['INF', 0, 4, 4], ['ARM', 0, 2, 2], ['CAS', 0, 8, 2], ['INF', 1, 6, 4], ['INF', 0, 4, 5]], (G) => { K.at(G, 5, 4).t = 'hill'; K.at(G, 3, 2).t = 'mount'; K.at(G, 2, 3).t = 'forest'; K.at(G, 9, 2).t = 'ocean'; K.at(G, 1, 2).t = 'swamp'; });
  const cost = (u, q, r) => (K.reachable(G, u).get(r * G.w + q) || {}).cost;
  assert.equal(cost(inf, 5, 4), 2); assert.equal(cost(inf, 6, 4), undefined); assert.equal(K.reachable(G, inf).get(5 * G.w + 4).stop, false); assert.equal(cost(inf, 4, 6), 2);
  assert.equal(cost(arm, 3, 2), undefined); assert.equal(cost(arm, 2, 3), 2); assert.equal(cost(arm, 1, 2), 3); assert.equal(cost(cas, 9, 2), 1);
  same(G, { type: 'MOVE', id: inf.id, q: mate.q, r: mate.r }, /止まれません/); same(G, { type: 'MOVE', id: inf.id, q: foe.q, r: foe.r }, /届きません/); same(G, { type: 'MOVE', id: inf.id, q: 99, r: 0 }, /届きません/);
  const r = ok(K.apply(G, { type: 'MOVE', id: inf.id, q: 4, r: 6 })); assert.deepEqual(r.path.map((p) => [p.q, p.r]).at(-1), [4, 6]); assert.equal(r.path.length, 3);
  const ship = field([['PAT', 0, 5, 5]], (G) => { for(const [q, r, t] of [[5, 5, 'ocean'], [6, 5, 'coast'], [7, 5, 'harbor'], [4, 5, 'bridge']]) K.at(G, q, r).t = t; }); const s = ship.us[0], all = K.reachable(ship.G, s); assert.equal(all.size, 3); assert.ok(all.has(5 * 12 + 7));
});
test('T03 移動と主行動は1回ずつ。主行動のあとは動けない', () => {
  const { G, us: [a, art, foe] } = field([['INF', 0, 4, 4], ['ART', 0, 4, 2], ['INF', 1, 5, 4]]);
  same(G, { type: 'MOVE', id: foe.id, q: 6, r: 4 }, /自軍/); ok(K.apply(G, { type: 'MOVE', id: a.id, q: 4, r: 5 })); same(G, { type: 'MOVE', id: a.id, q: 4, r: 4 }, /移動済み/); ok(K.apply(G, { type: 'ATTACK', id: a.id, target: foe.id })); same(G, { type: 'ATTACK', id: a.id, target: foe.id }, /行動済み/); same(G, { type: 'WAIT', id: a.id }, /行動済み/);
  ok(K.apply(G, { type: 'MOVE', id: art.id, q: 4, r: 1 })); same(G, { type: 'ATTACK', id: art.id, target: foe.id }, /移動したターンは撃てません/);
  const b = field([['INF', 0, 4, 4]]); ok(K.apply(b.G, { type: 'WAIT', id: b.us[0].id })); same(b.G, { type: 'MOVE', id: b.us[0].id, q: 4, r: 5 }, /行動済み/); same(b.G, { type: 'NONE', id: b.us[0].id }, /行動済み|知らない/); same(b.G, null, /正しくありません/);
});
test('T04 攻撃: 式、相性、地形、施設、補給不足、反撃、射程', () => {
  const { G, us: [arm, inf] } = field([['ARM', 0, 4, 4], ['INF', 1, 5, 4]]);
  assert.equal(K.damage(G, arm, inf, 1), 58); // 仕様の例
  K.at(G, 5, 4).t = 'forest'; assert.equal(K.damage(G, arm, inf, 1), Math.floor(55 * 1.2 * 0.8 * 100 / 112)); K.at(G, 5, 4).t = 'mount'; K.at(G, 5, 4).f = 'home'; assert.equal(K.cover(G, inf), 0.45);
  K.at(G, 5, 4).t = 'plain'; K.at(G, 5, 4).f = null; arm.short = true; assert.equal(K.damage(G, arm, inf, 1), Math.floor(55 * 1.2 * 0.75 * 100 / 112)); arm.short = false; arm.hp = 50; assert.equal(K.damage(G, arm, inf, 1), Math.floor(55 * 1.2 * 0.75 * 100 / 112)); arm.hp = 100;
  const r = ok(K.apply(G, { type: 'ATTACK', id: arm.id, target: inf.id })); assert.ok(r.hit >= 53 && r.hit <= 64); assert.equal(inf.hp, 100 - r.hit); assert.ok(r.back >= 1); assert.equal(arm.hp, 100 - r.back); assert.equal(inf.acted, false);
  const far = field([['ART', 0, 4, 4], ['ARM', 1, 6, 4], ['ARM', 1, 5, 4], ['CAS', 1, 4, 6], ['ARM', 1, 9, 4]]), [art, two, one, air, off] = far.us; same(far.G, { type: 'ATTACK', id: art.id, target: one.id }, /射程/); same(far.G, { type: 'ATTACK', id: art.id, target: off.id }, /射程/); same(far.G, { type: 'ATTACK', id: art.id, target: air.id }, /航空は攻撃できません/); assert.equal(ok(K.apply(far.G, { type: 'ATTACK', id: art.id, target: two.id })).back, 0);
  const weak = field([['ENG', 0, 4, 4, { hp: 1, short: true }], ['ARM', 1, 5, 4]]); assert.ok(K.damage(weak.G, weak.us[0], weak.us[1], 0.9) >= 1);
  const air2 = field([['AA', 0, 4, 4], ['CAS', 1, 5, 4]], (G) => { K.at(G, 5, 4).t = 'mount'; }); assert.equal(K.cover(air2.G, air2.us[1]), 0); // 航空に地形は効かない
});
test('T05 予測の範囲に必ず収まり、乱数は進まない', () => {
  let kills = 0;
  for(let s = 0; s < 400; s++){
    const types = Object.keys(D.unit), { G, us: [a, b] } = field([[types[s % 10], 0, 4, 4, { hp: 10 + (s * 37) % 91 }], [types[(s * 7 + (s >> 4)) % 10], 1, 4 + D.unit[types[s % 10]].range[0], 4, { hp: 5 + (s * 53) % 96 }]]); G.rng = s * 7919;
    if(!K.canHit(a, b)) continue; const p = K.preview(G, a, b), before = copy(G); K.preview(G, a, b); K.actionsOf(G, a); K.forecast(G, 0); assert.deepEqual(copy(G), before);
    const ah = a.hp, r = ok(K.apply(G, { type: 'ATTACK', id: a.id, target: b.id })); assert.ok(r.hit >= p.hit[0] && r.hit <= p.hit[1]); assert.ok(b.hp >= p.left[1] && b.hp <= p.left[0]); assert.ok(r.back >= p.back[0] && r.back <= p.back[1], `${r.back} ${p.back}`);
    if(r.killed) kills++; if(p.kill === 'sure') assert.ok(r.killed); if(p.kill === 'no') assert.ok(!r.killed); assert.ok(a.hp >= 0 && a.hp <= ah);
  } assert.ok(kills > 20);
});
test('T06 占領: 歩兵だけ、HPで進み、離れたり倒れたりすると0、所有はその場で、利用は次のターン', () => {
  const { G, us: [inf, arm, foe] } = field([['INF', 0, 4, 4], ['ARM', 0, 6, 6], ['ARM', 1, 4, 6]], (G, put) => { put('home', 1, 4, 4); K.at(G, 4, 4).lv = 3; put('home', -1, 6, 6); }); const c = K.at(G, 4, 4);
  same(G, { type: 'CAPTURE', id: arm.id }, /歩兵だけ/); assert.equal(ok(K.apply(G, { type: 'CAPTURE', id: inf.id })).progress, 60); pass(G, 2); ok(K.apply(G, { type: 'MOVE', id: inf.id, q: 4, r: 3 })); assert.equal(c.cap, 0); pass(G, 2); ok(K.apply(G, { type: 'MOVE', id: inf.id, q: 4, r: 4 })); inf.hp = 50; assert.equal(ok(K.apply(G, { type: 'CAPTURE', id: inf.id })).progress, 30);
  pass(G, 2); inf.hp = 100; assert.equal(ok(K.apply(G, { type: 'CAPTURE', id: inf.id })).progress, 90); pass(G, 2); assert.ok(ok(K.apply(G, { type: 'CAPTURE', id: inf.id })).taken); assert.equal(c.owner, 0); assert.equal(c.lv, 2); assert.equal(c.cap, 0); assert.equal(c.linked, false); same(G, { type: 'UPGRADE', q: 4, r: 4 }, /つながっていません/); pass(G, 2); assert.equal(c.linked, true);
  c.owner = 1; c.cap = 60; c.capBy = inf.id; inf.hp = 1; G.turn = 1; foe.q = 4; foe.r = 5; foe.acted = false; ok(K.apply(G, { type: 'ATTACK', id: foe.id, target: inf.id })); assert.equal(c.cap, 0); assert.equal(c.capBy, null);
});
test('T07 経済: 収入、投資、資金不足、1ターン1回', () => {
  const { G } = field([], (G, put) => { put('home', 0, 2, 2); put('plant', 0, 3, 2); put('home', 0, 11, 5); }); G.units = [K.spawn(G, 'INF', 0, 1, 1), K.spawn(G, 'INF', 1, 9, 9)]; const s = G.sides[0];
  assert.equal(K.forecast(G, 0).income, 400 + 250 + 150 + 125); // 遠い住宅は孤立で半分
  s.credits = 600; ok(K.apply(G, { type: 'UPGRADE', q: 2, r: 2 })); assert.equal(s.credits, 0); same(G, { type: 'UPGRADE', q: 2, r: 2 }, /今ターン投資/); same(G, { type: 'UPGRADE', q: 3, r: 2 }, /資金/); same(G, { type: 'UPGRADE', q: 0, r: 0 }, /投資できない/);
  pass(G, 2); assert.equal(s.credits, 400 + 400 + 150 + 125); s.credits = 9000; ok(K.apply(G, { type: 'UPGRADE', q: 2, r: 2 })); assert.equal(s.credits, 8000); ok(K.apply(G, { type: 'UPGRADE', q: 3, r: 2 })); pass(G, 2); assert.equal(s.capacity, 6 + 5); same(G, { type: 'UPGRADE', q: 2, r: 2 }, /最大/);
});
test('T08 生産: 分類、占有、二重、資金、上限、すぐは動けない', () => {
  const { G } = field([['INF', 0, 5, 5], ['INF', 1, 9, 9]], (G, put) => { put('army', 0, 2, 2); put('army', 1, 8, 8); put('air', 0, 11, 1); K.at(G, 11, 1).linked = false; }); const s = G.sides[0], go = (q, r, unit) => ({ type: 'PRODUCE', q, r, unit }); s.credits = 9999;
  same(G, go(2, 2, 'CAS'), /作れません/); same(G, go(0, 0, 'ARM'), /作れません/); same(G, go(2, 2, 'toString'), /作れません/); same(G, go(8, 8, 'INF'), /自軍の施設/); same(G, go(11, 1, 'INT'), /つながっていません/); s.credits = 100; same(G, go(2, 2, 'ARM'), /資金/); s.credits = 9999;
  const id = ok(K.apply(G, go(2, 2, 'ARM'))).unit; assert.equal(s.credits, 9999 - 1300); same(G, { type: 'MOVE', id, q: 2, r: 3 }, /行動済み/); K.byId(G, id).q = 7; same(G, go(2, 2, 'INF'), /今ターン生産/); K.byId(G, id).q = 2; pass(G, 2); same(G, go(2, 2, 'INF'), /部隊がいます/); ok(K.apply(G, { type: 'MOVE', id, q: 2, r: 3 }));
  while(K.army(G, 0).length < 32) K.spawn(G, 'INF', 0, 0, 9); same(G, go(0, 0, 'INF'), /32まで/);
});
test('T09 補給: 敵が割り込むと途切れ、次のターンに収入と能力が下がる。配分は優先→低HP→番号', () => {
  const { G, us: [near, cut, foe] } = field([['INF', 0, 2, 0], ['REC', 0, 9, 0], ['INF', 1, 11, 9]], (G, put) => { put('home', 0, 8, 0); for(let q = 0; q < 12; q++) for(const r of [1, 2]) K.at(G, q, r).t = 'ocean'; });
  pass(G, 2); assert.equal(near.short, false); assert.equal(cut.short, false); const rich = G.sides[0].income; foe.q = 5; foe.r = 0; assert.equal(cut.short, false); assert.ok(K.forecast(G, 0).short.includes(cut.id));
  pass(G, 2); assert.equal(G.sides[0].income, rich - 125); assert.equal(cut.short, true); assert.equal(K.power(cut), 5); assert.equal(K.at(G, 8, 0).linked, false); same(G, { type: 'UPGRADE', q: 8, r: 0 }, /つながっていません/);
  const many = field([['ARM', 0, 1, 0], ['ARM', 0, 1, 1], ['ARM', 0, 2, 0], ['ARM', 0, 0, 2, { hp: 60 }], ['INF', 1, 9, 9]]); ok(K.apply(many.G, { type: 'SET_PRIORITY', id: many.us[2].id })); pass(many.G, 2); assert.deepEqual(many.us.slice(0, 4).map((u) => u.short), [false, true, false, false]); assert.equal(many.G.sides[0].used, 6);
  const sea = field([['PAT', 0, 9, 3], ['PAT', 0, 11, 3], ['CAS', 0, 3, 8], ['CAS', 0, 3, 9], ['INF', 1, 9, 9]], (G, put) => { for(let q = 4; q < 12; q++) K.at(G, q, 3).t = 'ocean'; put('port', 0, 3, 3); K.at(G, 3, 3).t = 'harbor'; put('air', 0, 3, 2); for(const [q, r] of [[1, 9], [1, 8], [2, 8]]) put('plant', 0, q, r); }); const f = K.forecast(sea.G, 0); assert.deepEqual(f.short, [sea.us[1].id, sea.us[3].id]); // 海6、空6まで
});
test('修復: 施設の上で自動、工兵隊の修理', () => {
  const { G, us: [arm, eng, hurt] } = field([['ARM', 0, 2, 2, { hp: 95 }], ['ENG', 0, 4, 4], ['REC', 0, 5, 4, { hp: 90 }], ['INF', 1, 9, 9]], (G, put) => put('army', 0, 2, 2)); G.sides[0].credits = 1000;
  same(G, { type: 'REPAIR', id: eng.id, target: arm.id }, /隣/); same(G, { type: 'REPAIR', id: eng.id, target: eng.id }, /隣/); same(G, { type: 'REPAIR', id: arm.id, target: eng.id }, /工兵/); ok(K.apply(G, { type: 'REPAIR', id: eng.id, target: hurt.id })); assert.equal(hurt.hp, 100); assert.equal(G.sides[0].credits, 800);
  pass(G, 2); assert.equal(arm.hp, 100); assert.equal(G.sides[0].credits, 800 + 500 - 100); eng.short = true; hurt.hp = 50; same(G, { type: 'REPAIR', id: eng.id, target: hurt.id }, /補給/);
});
test('T11 勝敗: 指令所、全滅、ラウンド上限、引き分け', () => {
  let { G, us: [inf] } = field([['INF', 0, 11, 9], ['ARM', 1, 2, 9]], (G, put) => put('home', 1, 8, 8)); ok(K.apply(G, { type: 'CAPTURE', id: inf.id })); pass(G, 2); ok(K.apply(G, { type: 'CAPTURE', id: inf.id })); assert.equal(G.phase, 'OVER'); assert.deepEqual([G.result.winner, G.result.why], [0, 'hq']); assert.equal(K.at(G, 8, 8).owner, -1); assert.equal(K.army(G, 1).length, 0); same(G, { type: 'END_TURN' }, /終わって/); assert.equal(K.check(G), null); assert.ok(K.score(G) > 0); assert.equal(K.score(G, 1), 0);
  let f = field([['ARM', 0, 4, 4], ['INF', 0, 11, 9], ['INF', 1, 5, 4, { hp: 1 }]]); ok(K.apply(f.G, { type: 'ATTACK', id: f.us[0].id, target: f.us[2].id })); assert.equal(f.G.result.why, 'wiped'); // 指令所を踏まれて生産できない
  f = field([['ARM', 0, 4, 4], ['INF', 1, 5, 4, { hp: 1 }]]); ok(K.apply(f.G, { type: 'ATTACK', id: f.us[0].id, target: f.us[1].id })); assert.equal(f.G.phase, 'PLAY'); // まだ作れる
  f = field([['ARM', 0, 4, 4], ['INF', 1, 8, 8]]); f.G.round = 18; pass(f.G); assert.equal(f.G.phase, 'PLAY'); pass(f.G); assert.deepEqual([f.G.result.winner, f.G.result.why], [-1, 'rounds']); assert.deepEqual(f.G.result.points, [6, 6]);
  f = field([['ARM', 0, 4, 4], ['INF', 1, 8, 8]], (G, put) => put('home', 0, 3, 3)); f.G.round = 18; pass(f.G, 2); assert.equal(f.G.result.winner, 0);
});
test('T10 T12 CPUは全難易度で合法手だけ。保存して戻しても同じ結果。壊れた保存は見分ける', () => {
  for(const m of K.MAPS) for(const level of ['easy', 'normal', 'hard']){
    const G = K.newGame(m.id, level, 11, [true, true]); let steps = 0; const begin = G.sides.map((s) => s.credits); assert.equal(begin.length, 2);
    while(G.phase === 'PLAY' && G.round < 7){ K.cpuStep(G); assert.equal(K.check(G), null); assert.ok(++steps < 2000); }
    const B = copy(G); for(let i = 0; i < 60 && G.phase === 'PLAY'; i++){ K.cpuStep(G); K.cpuStep(B); } assert.deepEqual(copy(G), B);
  }
  const G = K.newGame('A'); for(const f of [(g) => { g.schemaVersion = 9; }, (g) => { g.units[0].q = 99; }, (g) => { g.sides[0].credits = -1; }, (g) => { g.cells.pop(); }, (g) => { g.units[1].q = g.units[0].q; g.units[1].r = g.units[0].r; }, (g) => { delete g.sides; }]){ const x = copy(G); f(x); assert.notEqual(K.check(x), null); } assert.notEqual(K.check(null), null);
});
test('T15 AI対AIで各作戦を10回完走', () => {
  for(const m of K.MAPS) for(let s = 0; s < 10; s++){ const G = K.newGame(m.id, ['easy', 'normal', 'hard'][s % 3], 100 + s, [true, true]); let n = 0; while(G.phase === 'PLAY'){ K.cpuStep(G); assert.ok(++n < 9000); } assert.ok(G.result); assert.equal(K.check(G), null); }
});
