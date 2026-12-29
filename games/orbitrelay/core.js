/* ORBIT RELAY の中身。毎秒60回の固定きざみ。時刻はすべて tick（1/60秒）で持つ。 */
const OrbitCore = (() => {
  const Random = typeof NazoRandom !== 'undefined' ? NazoRandom : require('../common/random.js');
  const HZ = 60, T = (seconds) => Math.round(seconds * HZ);
  const CONFIG = Object.freeze({
    width: 360, height: 640, cx: 180, cy: 300, radius: [82, 126], playerR: 9, startAngle: 270,
    switchTicks: 0.18 * HZ, cooldown: T(0.30), hp: 3, protect: T(1), comboLife: T(6),
    warn: { H01: T(1.2), H02: T(1.2), H03: T(1.0) }, life: { H01: T(6), H02: T(6), H03: T(0.9) }, hazardR: { H01: 12, H02: 10, H03: 13 },
    pickupR: 10, pickupLife: { C01: T(8), C02: T(4) }, base: { C01: 100, C02: 200 }, charge: { C01: 10, C02: 20 },
    highFrom: T(20), highRate: 0.15, maxPickups: 3, firstPickup: T(1), firstHazard: T(5),
    clear: 32, sideAngle: 20, tries: 10, horizon: T(7.2), branch: T(0.1),
    gaugeFull: 100, repairScore: 500, gaugeLoss: 20, secondScore: 5, maxScore: 999999999, ramp: T(2),
    tiers: [
      { from: 0, speed: 85, hazard: 3.5, max: 2, pickup: 2.5, rate: [100, 0, 0] },
      { from: 25, speed: 100, hazard: 2.8, max: 3, pickup: 2.2, rate: [70, 30, 0] },
      { from: 45, speed: 115, hazard: 2.3, max: 4, pickup: 2.1, rate: [45, 35, 20] },
      { from: 75, speed: 130, hazard: 1.9, max: 5, pickup: 1.9, rate: [35, 40, 25] },
      { from: 120, speed: 145, hazard: 1.6, max: 6, pickup: 1.8, rate: [30, 40, 30] }
    ]
  });
  const C = CONFIG, RAD = Math.PI / 180;

  function tierAt(tick, practice){
    if(practice !== null) return C.tiers[practice];
    let i = C.tiers.length - 1;
    while(tick < C.tiers[i].from * HZ) i--;
    return C.tiers[i];
  }
  // 角速度。段階が変わったら2秒かけて変える
  function speedAt(tick, practice){
    const tier = tierAt(tick, practice), i = C.tiers.indexOf(tier);
    if(practice !== null || i === 0) return tier.speed;
    const p = Math.min(1, (tick - tier.from * HZ) / C.ramp);
    return C.tiers[i - 1].speed + (tier.speed - C.tiers[i - 1].speed) * p;
  }
  // 角度は時刻だけで決まる。一度計算したら使い回す
  const tables = {};
  function thetaAt(tick, practice){
    const t = tables[practice] || (tables[practice] = [C.startAngle]);
    while(t.length <= tick) t.push(t[t.length - 1] + speedAt(t.length - 1, practice) / HZ);
    return t[tick];
  }
  const xy = (radius, angle) => [C.cx + radius * Math.cos(angle * RAD), C.cy + radius * Math.sin(angle * RAD)];
  function radiusAt(lane, switched, tick){
    const e = Math.min(1, (tick - switched) / C.switchTicks);
    return C.radius[1 - lane] + (C.radius[lane] - C.radius[1 - lane]) * e * e * (3 - 2 * e);
  }
  const playerAt = (tick, lane, switched, practice) => xy(radiusAt(lane, switched, tick), thetaAt(tick, practice));
  const hazardAngle = (h, tick) => h.angle - h.speed * Math.max(0, tick - h.active) / HZ;
  const hazardAt = (h, tick) => xy(C.radius[h.lane], hazardAngle(h, tick));
  const isActive = (h, tick) => tick >= h.active && tick < h.end;

  // 1きざみの間の相対的な動き(ax,ay)→(bx,by)が、原点から r 以内を通るか
  function sweeps(ax, ay, bx, by, r){
    const dx = bx - ax, dy = by - ay, d = dx * dx + dy * dy;
    const p = d ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d)) : 0;
    const x = ax + dx * p, y = ay + dy * p;
    return x * x + y * y <= r * r;
  }
  function meets(p0, p1, o0, o1, r){ return sweeps(p0[0] - o0[0], p0[1] - o0[1], p1[0] - o1[0], p1[1] - o1[1], r); }
  function hits(h, p0, p1, tick){ // tick-1 → tick
    if(!isActive(h, tick)) return false;
    const o1 = hazardAt(h, tick);
    return tick === h.active ? meets(p1, p1, o1, o1, C.playerR + C.hazardR[h.type]) : meets(p0, p1, hazardAt(h, tick - 1), o1, C.playerR + C.hazardR[h.type]);
  }

  /* 0.1秒ごとに「切り替える／しない」を試し、無傷で horizon（全脅威が消えるまで）先へ行ける切替時刻の一覧を返す。無ければ null */
  function findPath(s, hazards, horizon = C.horizon){
    let states = [{ lane: s.lane, switched: s.switched, parent: null, at: null }];
    const start = s.tick;
    let marks = hazards.map((h) => hazardAt(h, start));
    for(let k = start; k < start + horizon; k += C.branch){
      const next = new Map();
      for(const q of states){
        for(const flip of k - q.switched >= C.cooldown ? [false, true] : [false]){
          const n = flip ? { lane: 1 - q.lane, switched: k, parent: q, at: k } : q;
          const key = `${n.lane}/${Math.max(n.switched, k - C.cooldown)}`; // 落ち着いた後はいつ切り替えたかを問わない
          if(!next.has(key)) next.set(key, n);
        }
      }
      states = [...next.values()].map((q) => ({ q, p: playerAt(k, q.lane, q.switched, s.practice) }));
      for(let t = k + 1; t <= k + C.branch && states.length; t++){
        const now = hazards.map((h) => hazardAt(h, t));
        states = states.filter((e) => {
          const p = playerAt(t, e.q.lane, e.q.switched, s.practice), before = e.p; e.p = p;
          return !hazards.some((h, i) => isActive(h, t) && (t === h.active ? meets(p, p, now[i], now[i], C.playerR + C.hazardR[h.type]) : meets(before, p, marks[i], now[i], C.playerR + C.hazardR[h.type])));
        });
        marks = now;
      }
      if(!states.length) return null;
      states = states.map((e) => e.q);
    }
    const list = [];
    for(let q = states[0]; q.parent; q = q.parent) list.unshift(q.at);
    return list;
  }

  /* ---------- 進行 ---------- */
  function createSim(seed, practice = null){
    return {
      seed, practice, random: new Random(seed), tick: 0, lane: 0, switched: -1000,
      hp: C.hp, protectedUntil: 0, hits: 0, lastHit: null, score: 0, combo: 0, bestCombo: 0, lastPick: 0, gauge: 0, collected: 0, repairs: 0, switches: 0,
      hazards: [], pickups: [], nextHazard: C.firstHazard, nextPickup: C.firstPickup, pickupCount: 0, id: 0, over: false, events: []
    };
  }
  const multiplier = (n) => Math.min(3, 1 + 0.2 * Math.floor((n - 1) / 3));
  const emit = (s, type, extra) => s.events.push({ type, tick: s.tick, ...extra });
  const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 >= C.clear * C.clear;
  const apart = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);

  function spawnHazard(s, tier){
    const r = s.random, roll = r.next() * 100;
    const type = roll < tier.rate[0] ? 'H01' : roll < tier.rate[0] + tier.rate[1] ? 'H02' : 'H03';
    const me = playerAt(s.tick, s.lane, s.switched, s.practice);
    for(let i = 0; i < C.tries; i++){
      const lane = r.int(0, 1), angle = r.int(0, 11) * 30, speed = type === 'H02' ? r.range(30, 50) : 0;
      const h = { id: s.id, type, lane, angle, speed, born: s.tick, active: s.tick + C.warn[type], end: s.tick + C.warn[type] + C.life[type] };
      const at = hazardAt(h, s.tick);
      if(!far(at, me)) continue;
      if(s.hazards.some((o) => !far(at, hazardAt(o, s.tick)) || (o.lane !== lane && apart(hazardAngle(o, s.tick), angle) <= C.sideAngle))) continue;
      if(s.pickups.some((p) => !far(at, xy(C.radius[p.lane], p.angle)))) continue;
      const path = findPath(s, [...s.hazards, h]);
      if(!path) continue;
      s.id++; s.hazards.push(h); emit(s, 'warn', { hazard: h, path });
      return true;
    }
    emit(s, 'skip'); return false;
  }
  function spawnPickup(s){
    const r = s.random, first = s.pickupCount < 2;
    const type = s.tick >= C.highFrom && r.next() < C.highRate ? 'C02' : 'C01';
    const theta = thetaAt(s.tick, s.practice), me = playerAt(s.tick, s.lane, s.switched, s.practice);
    for(let i = 0; i < C.tries; i++){
      // 最初の2個は、内→外の順に、少し先へ置く
      const lane = first ? s.pickupCount : r.int(0, 1), angle = first ? theta + 80 + i * 15 : r.int(0, 11) * 30, at = xy(C.radius[lane], angle);
      if(!far(at, me) || s.hazards.some((h) => !far(at, hazardAt(h, s.tick))) || s.pickups.some((p) => !far(at, xy(C.radius[p.lane], p.angle)))) continue;
      s.pickups.push({ id: s.id++, type, lane, angle, born: s.tick, end: s.tick + C.pickupLife[type] }); s.pickupCount++;
      return;
    }
  }

  // 順番: 移動 → 物の更新 → 脅威 → 終了判定 → 回収 → 得点
  function step(s, press = false){
    s.events.length = 0;
    if(s.over) return s;
    if(press && s.tick - s.switched >= C.cooldown){ s.lane = 1 - s.lane; s.switched = s.tick; s.switches++; emit(s, 'switch'); }
    const p0 = playerAt(s.tick, s.lane, s.switched, s.practice);
    s.tick++;
    const p1 = playerAt(s.tick, s.lane, s.switched, s.practice), tier = tierAt(s.tick, s.practice);

    s.hazards = s.hazards.filter((h) => s.tick < h.end);
    s.pickups = s.pickups.filter((p) => s.tick < p.end);
    if(s.combo && s.tick - s.lastPick >= C.comboLife){ s.combo = 0; emit(s, 'comboEnd'); }
    if(s.tick >= s.nextHazard){
      if(s.hazards.length < tier.max) spawnHazard(s, tier);
      s.nextHazard = s.tick + T(tier.hazard * s.random.range(0.9, 1.1));
    }
    if(s.tick >= s.nextPickup){
      if(s.pickups.length < C.maxPickups) spawnPickup(s);
      s.nextPickup = s.tick + T(tier.pickup * s.random.range(0.9, 1.1));
    }

    if(s.tick >= s.protectedUntil){
      const h = s.hazards.find((x) => hits(x, p0, p1, s.tick));
      if(h){
        s.hazards = s.hazards.filter((x) => x !== h);
        s.protectedUntil = s.tick + C.protect; s.combo = 0; s.gauge = Math.max(0, s.gauge - C.gaugeLoss); s.hits++; s.lastHit = h.type;
        if(s.practice === null) s.hp--;
        emit(s, 'hit', { hazard: h });
        if(s.hp === 0){ s.over = true; emit(s, 'over'); return s; }
      }
    }
    for(const p of s.pickups){
      const at = xy(C.radius[p.lane], p.angle);
      if(!meets(p0, p1, at, at, C.playerR + C.pickupR)) continue;
      p.end = 0; s.collected++; s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo); s.lastPick = s.tick;
      const gain = Math.floor(C.base[p.type] * multiplier(s.combo) + 1e-9);
      s.score += gain; s.gauge += C.charge[p.type]; emit(s, 'pick', { gain, at, up: multiplier(s.combo) > multiplier(Math.max(1, s.combo - 1)) });
      if(s.gauge >= C.gaugeFull){ s.gauge -= C.gaugeFull; s.score += C.repairScore; s.hp = Math.min(C.hp, s.hp + 1); s.repairs++; emit(s, 'repair'); }
    }
    s.pickups = s.pickups.filter((p) => p.end);
    if(s.tick % HZ === 0) s.score += C.secondScore;
    s.score = Math.min(C.maxScore, s.score);
    return s;
  }
  return { CONFIG, HZ, tierAt, speedAt, thetaAt, radiusAt, playerAt, hazardAt, isActive, xy, multiplier, findPath, createSim, step };
})();
if(typeof module !== 'undefined') module.exports = OrbitCore;
