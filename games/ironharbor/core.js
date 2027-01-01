/* IRON HARBOR のルールとCPU。画面には触らない。
   状態 G は JSON にそのまま書ける。変更は apply(G, 命令) だけで行い、だめな命令は G を変えずに { error } を返す。
   乱数は G.rng だけに残り、予測（preview）や画面の操作では進まない */
const HarborCore = (() => {
  const node = typeof module !== 'undefined';
  const D = node ? require('./data.js') : HarborData, MAPS = node ? require('./maps.js') : HarborMaps, Random = node ? require('../common/random.js') : NazoRandom;
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const mapOf = (G) => MAPS.find((m) => m.id === G.mapId);
  const at = (G, q, r) => q >= 0 && r >= 0 && q < G.w && r < G.h ? G.cells[r * G.w + q] : null;
  const unitAt = (G, q, r) => G.units.find((u) => u.q === q && u.r === r) || null;
  const byId = (G, id) => G.units.find((u) => u.id === id) || null;
  const def = (u) => D.unit[u.type], catOf = (u) => def(u).cat, ground = (u) => 'PV'.includes(catOf(u));
  const dist = (a, b) => { const q = a.q - b.q, r = a.r - b.r; return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); };
  const around = (G, c) => DIRS.map(([q, r]) => at(G, c.q + q, c.r + r)).filter(Boolean);
  const stepCost = (c, cat) => D.terrain[c.t].cost[cat];
  const landed = (c) => stepCost(c, 'P') > 0, wet = (c) => stepCost(c, 'N') > 0;
  const other = (side) => 1 - side;
  const facilities = (G, side) => G.cells.filter((c) => c.f && c.owner === side);
  const army = (G, side) => G.units.filter((u) => u.side === side);

  function newGame(mapId, level = 'normal', seed = 1, cpu = [false, true], first = 0){
    const m = MAPS.find((e) => e.id === mapId); if(!m) throw new Error('地図がありません');
    const G = {
      schemaVersion: D.schemaVersion, mapId, w: m.w, h: m.h, level, seed, rng: Random.mix(seed, 1), aiRng: Random.mix(seed, 2), round: 1, limit: m.rounds, first, turn: first, phase: 'PLAY', result: null, serial: 0,
      sides: cpu.map((c) => ({ credits: m.credits, cpu: c, income: 0, capacity: 0, used: 0, out: false, spent: 0, kills: 0, losses: 0, taken: 0 })),
      cells: m.terrain.flatMap((row, r) => row.split(' ').map((t, q) => ({ q, r, t, f: null, owner: -1, lv: 1, cap: 0, capBy: null, up: false, made: false, linked: false }))), units: [], log: []
    };
    for(const f of m.facilities) Object.assign(at(G, f.q, f.r), { f: f.kind, owner: f.owner });
    for(const u of m.units) spawn(G, u.type, u.side, u.q, u.r);
    startTurn(G); return G;
  }
  function spawn(G, type, side, q, r){ const u = { id: ++G.serial, type, side, q, r, hp: 100, moved: false, acted: false, short: false, prio: false, born: G.round }; G.units.push(u); return u; }

  /* ---------- 補給 ---------- */
  // from から、ok なマスだけを通って limit 歩以内
  function flood(G, from, limit, ok){
    const seen = new Map(from.map((c) => [c, 0])); let edge = from;
    for(let n = 1; n <= limit && edge.length; n++){ const next = []; for(const c of edge) for(const d of around(G, c)) if(!seen.has(d) && ok(d)){ seen.set(d, n); next.push(d); } edge = next; }
    return seen;
  }
  // 今の盤面での補給網。linked は連結した施設、reach は陸・海・空それぞれの補給範囲
  function network(G, side){
    const foe = new Set(G.units.filter((u) => u.side !== side).map((u) => at(G, u.q, u.r)));
    const free = (c) => !foe.has(c) && !(c.f && c.owner === other(side));
    const pass = (c) => landed(c) && free(c), linked = new Set(facilities(G, side).filter((c) => c.f === 'hq' && free(c)));
    for(let edge = [...linked]; edge.length;){ const seen = flood(G, edge, D.supply.link, pass); edge = [...seen.keys()].filter((c) => c.f && c.owner === side && !linked.has(c)); edge.forEach((c) => linked.add(c)); }
    const list = [...linked], air = list.filter((c) => c.f === 'air');
    const reach = { land: new Set(flood(G, list, D.supply.ground, pass).keys()), sea: new Set(flood(G, list.filter((c) => c.f === 'port'), D.supply.sea, (c) => wet(c) && free(c)).keys()), air: new Set(G.cells.filter((c) => air.some((a) => dist(a, c) <= D.supply.air))) };
    return { linked, reach, capacity: list.reduce((s, c) => s + capacityOf(c), 0) };
  }
  const capacityOf = (c) => { const f = D.facility[c.f]; return (f.capacity || 0) + ((f.grow && f.grow.capacity) || 0) * (c.lv - 1); };
  const incomeOf = (c) => { const f = D.facility[c.f]; return f.income + ((f.grow && f.grow.income) || 0) * (c.lv - 1); };
  const covers = (net, u, c) => net.reach[ground(u) ? 'land' : catOf(u) === 'N' ? 'sea' : 'air'].has(c);
  // 容量の配分。優先設定 → HPの低い順 → 番号順
  function ration(G, side, net){
    let left = net.capacity; const ok = new Set();
    for(const u of army(G, side).filter((e) => covers(net, e, at(G, e.q, e.r))).sort((a, b) => b.prio - a.prio || a.hp - b.hp || a.id - b.id)) if(def(u).supply <= left){ left -= def(u).supply; ok.add(u.id); }
    return { ok, used: net.capacity - left };
  }
  // 次のターン開始時にどうなるか（画面用）。今の盤面のままならの見込み
  function forecast(G, side){ const net = network(G, side), { ok, used } = ration(G, side, net); return { net, used, capacity: net.capacity, short: army(G, side).filter((u) => !ok.has(u.id)).map((u) => u.id), income: facilities(G, side).reduce((s, c) => s + Math.floor(incomeOf(c) * (net.linked.has(c) ? 1 : D.isolatedIncome)), 0), need: army(G, side).reduce((s, u) => s + def(u).supply, 0) }; }

  /* ---------- ターン ---------- */
  const note = (G, text, data = {}) => { G.log.push({ round: G.round, side: G.turn, text, ...data }); if(G.log.length > 400) G.log.shift(); };
  function startTurn(G){ // 補給 → 収入 → 修復 → 行動の回復
    const side = G.turn, s = G.sides[side], f = forecast(G, side);
    for(const c of facilities(G, side)){ c.linked = f.net.linked.has(c); c.up = c.made = false; }
    for(const u of army(G, side)) u.short = f.short.includes(u.id);
    if(G.round === 1 && side === G.first) f.income = Math.floor(f.income * D.firstIncome); // 先に動ける分の埋め合わせ
    s.capacity = f.capacity; s.used = f.used; s.income = f.income; s.credits += f.income; note(G, `収入 ${f.income}C`, { kind: 'income' });
    for(const u of army(G, side)){
      const c = at(G, u.q, u.r);
      if(u.hp < 100 && !u.short && c.f && c.owner === side && D.facility[c.f].makes.includes(catOf(u)) && s.credits >= D.heal.cost){ u.hp = Math.min(100, u.hp + D.heal.hp); s.credits -= D.heal.cost; s.spent += D.heal.cost; note(G, `${def(u).name}を修復`, { kind: 'heal', q: u.q, r: u.r }); }
      u.moved = u.acted = false;
    }
    wiped(G);
  }
  function endTurn(G){
    if(G.turn !== G.first){
      if(G.round >= G.limit){ const p = [0, 1].map((i) => points(G, i)); finish(G, p[0] === p[1] ? -1 : p[0] > p[1] ? 0 : 1, 'rounds'); return; }
      G.round++;
    }
    G.turn = other(G.turn); startTurn(G);
  }
  const points = (G, side) => Math.round((facilities(G, side).reduce((s, c) => s + (c.f === 'hq' ? D.points.hq : D.points.other), 0) + army(G, side).reduce((s, u) => s + u.hp / 100, 0)) * 100) / 100;
  function finish(G, winner, why){ G.phase = 'OVER'; G.result = { winner, why, round: G.round, points: [points(G, 0), points(G, 1)], left: [0, 1].map((i) => { const f = forecast(G, i); return { capacity: f.capacity, need: f.need, facilities: facilities(G, i).length }; }) }; }
  // 部隊がなく、使える生産施設もない側の負け
  function wiped(G){
    if(G.phase === 'OVER') return;
    for(const side of [0, 1]) if(!army(G, side).length){ const net = network(G, side); if(![...net.linked].some((c) => D.facility[c.f].makes)){ finish(G, other(side), 'wiped'); return; } }
  }

  /* ---------- 移動 ---------- */
  const power = (u) => Math.max(1, def(u).move - (u.short ? D.shortage.move : 0));
  // 行けるマス → { cost, from }。味方は通れるが止まれない（stop: false）。敵は通れない
  function reachable(G, u, budget = power(u)){
    const cat = catOf(u), busy = new Map(G.units.map((e) => [e.r * G.w + e.q, e])), start = u.r * G.w + u.q, best = new Map([[start, { cost: 0, from: null, stop: true }]]), queue = [[start, 0]];
    while(queue.length){
      let k = 0; for(let i = 1; i < queue.length; i++) if(queue[i][1] < queue[k][1]) k = i;
      const [id, cost] = queue.splice(k, 1)[0]; if(best.get(id).cost < cost) continue;
      for(const d of around(G, G.cells[id])){
        const step = stepCost(d, cat), key = d.r * G.w + d.q, who = busy.get(key); if(!step || (who && who.side !== u.side)) continue;
        const sum = cost + step; if(sum > budget || (best.has(key) && best.get(key).cost <= sum)) continue;
        best.set(key, { cost: sum, from: id, stop: !who || who === u }); queue.push([key, sum]);
      }
    }
    return best;
  }
  function pathTo(G, u, q, r){ const all = reachable(G, u), out = []; for(let k = r * G.w + q; k !== null; k = all.get(k).from){ if(!all.has(k)) return []; out.unshift({ q: k % G.w, r: Math.floor(k / G.w) }); } return out; }

  /* ---------- 戦闘 ---------- */
  function cover(G, u){ const c = at(G, u.q, u.r); return ground(u) ? Math.min(D.maxDef, D.terrain[c.t].def + (c.f ? D.facilityDef : 0)) / 100 : 0; }
  function damage(G, a, b, roll, { hp = a.hp, factor = 1 } = {}){
    const d = def(a), v = d.attack * d.vs[catOf(b)] * (0.5 + 0.5 * hp / 100) * (a.short ? D.shortage.attack : 1) * (1 - cover(G, b)) * 100 / (100 + def(b).def) * roll * factor;
    return Math.max(1, Math.floor(v + 1e-9));
  }
  const canHit = (a, b, d = dist(a, b)) => a.side !== b.side && def(a).vs[catOf(b)] > 0 && d >= def(a).range[0] && d <= def(a).range[1];
  const canCounter = (a, b, d = dist(a, b)) => d === 1 && canHit(b, a, d);
  function preview(G, a, b){ // 乱数は使わず、幅だけを返す
    const [low, high] = D.spread, hit = [damage(G, a, b, low), damage(G, a, b, high)], left = hit.map((n) => Math.max(0, b.hp - n));
    const back = canCounter(a, b) && left[0] > 0 ? [left[1] > 0 ? damage(G, b, a, low, { hp: left[1], factor: D.counter }) : 0, damage(G, b, a, high, { hp: left[0], factor: D.counter })] : [0, 0];
    return { hit, left, back, mine: back.map((n) => Math.max(0, a.hp - n)), kill: left[0] === 0 ? 'sure' : left[1] === 0 ? 'maybe' : 'no' };
  }
  const roll = (G) => { const r = new Random(G.rng), v = r.range(...D.spread); G.rng = r.a; return v; };
  function remove(G, u){ G.units = G.units.filter((e) => e !== u); leave(G, u); }
  function leave(G, u){ const c = at(G, u.q, u.r); if(c.capBy === u.id){ c.cap = 0; c.capBy = null; } }

  /* ---------- 命令 ---------- */
  function refuse(G, cmd){
    if(G.phase !== 'PLAY') return '作戦は終わっています';
    if(!cmd || typeof cmd !== 'object') return '命令が正しくありません';
    const side = G.turn, s = G.sides[side];
    if(cmd.type === 'END_TURN') return null;
    if(cmd.type === 'PRODUCE' || cmd.type === 'UPGRADE'){
      const c = at(G, cmd.q, cmd.r); if(!c || !c.f || c.owner !== side) return '自軍の施設ではありません';
      if(!c.linked) return '補給網につながっていません（占領した施設は次のターンから）';
      const on = unitAt(G, c.q, c.r);
      if(cmd.type === 'UPGRADE'){
        if(!D.facility[c.f].grow) return '投資できない施設です';
        if(c.lv >= 3) return '最大レベルです';
        if(c.up) return 'この施設には今ターン投資しました';
        if(on && on.side !== side) return '敵部隊がいます';
        return s.credits < D.upgrade[c.lv] ? '資金が足りません' : null;
      }
      const d = Object.hasOwn(D.unit, cmd.unit) && D.unit[cmd.unit];
      if(!d || !D.facility[c.f].makes.includes(d.cat)) return 'ここでは作れません';
      if(c.made) return 'この施設は今ターン生産しました';
      if(on) return '施設の上に部隊がいます';
      if(army(G, side).length >= D.maxUnits) return `部隊は${D.maxUnits}までです`;
      return s.credits < d.cost ? '資金が足りません' : null;
    }
    const u = byId(G, cmd.id); if(!u || u.side !== side) return '自軍の部隊ではありません';
    if(cmd.type === 'SET_PRIORITY') return null;
    if(u.acted) return 'この部隊は行動済みです';
    const d = def(u), c = at(G, u.q, u.r);
    if(cmd.type === 'WAIT') return null;
    if(cmd.type === 'MOVE'){
      if(u.moved) return 'この部隊は移動済みです';
      const e = at(G, cmd.q, cmd.r), m = e && reachable(G, u).get(cmd.r * G.w + cmd.q);
      return !m ? '届きません' : !m.stop ? '部隊がいるマスには止まれません' : e === c ? 'いまいる場所です' : null;
    }
    if(cmd.type === 'ATTACK'){
      const b = byId(G, cmd.target); if(!b || b.side === side) return '敵部隊ではありません';
      if(u.moved && d.still) return '移動したターンは撃てません';
      if(!d.vs[catOf(b)]) return `${D.category[catOf(b)]}は攻撃できません`;
      return canHit(u, b) ? null : '射程の外です';
    }
    if(cmd.type === 'CAPTURE') return !d.captures ? '歩兵だけが占領できます' : !c.f ? '施設がありません' : c.owner === side ? '自軍の施設です' : null;
    if(cmd.type === 'REPAIR'){
      const b = byId(G, cmd.target); if(!d.mends) return '工兵隊だけが修復できます';
      if(!b || b.side !== side || b === u || !ground(b) || dist(u, b) !== 1) return '隣の味方の地上部隊を選んでください';
      return b.hp >= 100 ? '傷んでいません' : u.short ? '補給がありません' : s.credits < D.mend.cost ? '資金が足りません' : null;
    }
    return '知らない命令です';
  }
  function apply(G, cmd){
    const error = refuse(G, cmd); if(error) return { error };
    const side = G.turn, s = G.sides[side], u = cmd.id === undefined ? null : byId(G, cmd.id), out = { type: cmd.type };
    const pay = (n) => { s.credits -= n; s.spent += n; };
    if(cmd.type === 'END_TURN'){ note(G, 'ターン終了', { kind: 'end' }); endTurn(G); }
    else if(cmd.type === 'PRODUCE'){ const d = D.unit[cmd.unit], c = at(G, cmd.q, cmd.r); pay(d.cost); c.made = true; const n = spawn(G, cmd.unit, side, c.q, c.r); n.moved = n.acted = true; out.unit = n.id; note(G, `${d.name}を生産`, { kind: 'make', q: c.q, r: c.r }); }
    else if(cmd.type === 'UPGRADE'){ const c = at(G, cmd.q, cmd.r); pay(D.upgrade[c.lv]); c.lv++; c.up = true; note(G, `${D.facility[c.f].name}をLv${c.lv}に`, { kind: 'up', q: c.q, r: c.r }); }
    else if(cmd.type === 'SET_PRIORITY') u.prio = !u.prio;
    else if(cmd.type === 'WAIT') u.acted = true;
    else if(cmd.type === 'MOVE'){ out.path = pathTo(G, u, cmd.q, cmd.r); leave(G, u); u.q = cmd.q; u.r = cmd.r; u.moved = true; }
    else if(cmd.type === 'REPAIR'){ const b = byId(G, cmd.target); pay(D.mend.cost); b.hp = Math.min(100, b.hp + D.mend.hp); u.acted = true; note(G, `${def(b).name}を修理`, { kind: 'heal', q: b.q, r: b.r }); }
    else if(cmd.type === 'CAPTURE'){
      const c = at(G, u.q, u.r), gain = Math.ceil(D.capture.rate * u.hp / 100); u.acted = true;
      c.cap = (c.capBy === u.id ? c.cap : 0) + gain; c.capBy = u.id; out.progress = Math.min(D.capture.need, c.cap);
      if(c.cap >= D.capture.need){
        const old = c.owner; Object.assign(c, { owner: side, cap: 0, capBy: null, linked: false, up: false, made: false, lv: Math.max(1, c.lv - 1) }); s.taken++; out.taken = true;
        note(G, `${D.facility[c.f].name}を占領！`, { kind: 'take', q: c.q, r: c.r });
        if(old >= 0 && !facilities(G, old).some((e) => e.f === 'hq')){ // 指令所を失った側の脱落
          G.sides[old].out = true; finish(G, side, 'hq'); // 戦果は中立化の前に数える
          for(const e of facilities(G, old)) Object.assign(e, { owner: -1, cap: 0, capBy: null, linked: false });
          G.units = G.units.filter((e) => e.side !== old);
        }
      }else note(G, `${D.facility[c.f].name}を占領中 ${c.cap}%`, { kind: 'cap', q: c.q, r: c.r });
    }else if(cmd.type === 'ATTACK'){
      const b = byId(G, cmd.target), n = damage(G, u, b, roll(G)); u.acted = true; out.target = { q: b.q, r: b.r, type: b.type, side: b.side }; out.from = { q: u.q, r: u.r };
      b.hp = Math.max(0, b.hp - n); out.hit = n; out.back = 0;
      if(!b.hp){ remove(G, b); s.kills++; G.sides[b.side].losses++; out.killed = true; }
      else if(canCounter(u, b)){ out.back = damage(G, b, u, roll(G), { factor: D.counter }); u.hp = Math.max(0, u.hp - out.back); if(!u.hp){ remove(G, u); s.losses++; G.sides[b.side].kills++; out.died = true; } }
      note(G, `${def(u).name}→${def(b).name} ${n}${out.killed ? ' 撃破！' : ''}${out.back ? ` 反撃${out.back}` : ''}${out.died ? ' やられた' : ''}`, { kind: 'hit', q: b.q, r: b.r }); wiped(G);
    }
    return out;
  }
  const actionsOf = (G, u) => ({ // 選んだ部隊ができること（画面用）
    targets: u.acted ? [] : G.units.filter((b) => !refuse(G, { type: 'ATTACK', id: u.id, target: b.id })), mend: u.acted ? [] : G.units.filter((b) => !refuse(G, { type: 'REPAIR', id: u.id, target: b.id })), capture: !refuse(G, { type: 'CAPTURE', id: u.id })
  });

  /* ---------- CPU ---------- */
  /* 1手ずつ「いちばん点の高い部隊の行動」を選び、動かしたら盤面を見直す。全部隊が動いたら投資と生産をして終える。
     見るのは盤面に出ている情報だけで、乱数の結果は見ない（期待値で考える） */
  const A = D.ai;
  const fields = new WeakMap(); // 地形は変わらないので、ゴールからの道のりを使い回す
  function distances(G, cat, goal){
    let cache = fields.get(G.cells); if(!cache) fields.set(G.cells, cache = new Map());
    const key = `${cat}${goal.q},${goal.r}`; if(cache.has(key)) return cache.get(key);
    const d = new Float32Array(G.cells.length).fill(999), q = [goal]; d[goal.r * G.w + goal.q] = 0;
    for(let i = 0; i < q.length; i++){ const c = q[i], base = d[c.r * G.w + c.q] + (stepCost(c, cat) || 1); for(const n of around(G, c)){ const k = n.r * G.w + n.q; if(stepCost(n, cat) && base < d[k]){ d[k] = base; q.push(n); } } }
    cache.set(key, d); return d;
  }
  const mean = (G, a, b, opt) => damage(G, a, b, 1, opt);
  // 敵が次のターンに各マスへ与えうる損害。部隊の分類ごと
  function threats(G, side){
    const list = []; for(const e of G.units) if(e.side !== side) for(const k of [0]){ const d = def(e), spots = new Set(); if(d.still) spots.add(e.r * G.w + e.q); else for(const [key, v] of reachable(G, { ...e, side: e.side })) if(v.stop) spots.add(key); list.push({ e, spots }); }
    const map = new Map(); // 敵 → 撃てるマスの集合
    for(const { e, spots } of list){ const hit = new Set(), [lo, hi] = def(e).range; for(const key of spots){ const q0 = key % G.w, r0 = Math.floor(key / G.w); for(let q = -hi; q <= hi; q++) for(let r = Math.max(-hi, -q - hi); r <= Math.min(hi, -q + hi); r++){ const n = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if(n >= lo && q0 + q >= 0 && r0 + r >= 0 && q0 + q < G.w && r0 + r < G.h) hit.add((r0 + r) * G.w + q0 + q); } } map.set(e.id, hit); }
    return map;
  }
  function think(G, side){ // 1手を選ぶあいだ使い回す見立て
    const net = network(G, side), foes = G.units.filter((u) => u.side !== side), mine = army(G, side), L = D.level[G.level];
    const worth = (list) => list.reduce((n, u) => n + def(u).cost * u.hp / 100, 1), ratio = worth(mine) / worth(foes);
    const fear = Math.max(A.brave, Math.min(1, 1.15 - A.late * G.round / G.limit - (ratio - 1) * A.lead - Math.min(A.rich, G.sides[side].credits / 10000))); // 優勢なとき、終盤、資金が余っているときは危険をおそれない
    return { side, net, foes, mine, L, fear, ratio, threat: L.threat ? threats(G, side) : new Map(), ownHq: facilities(G, side).find((c) => c.f === 'hq'), foeHq: facilities(G, other(side)).find((c) => c.f === 'hq'), takes: G.cells.filter((c) => c.f && c.owner !== side) };
  }
  // 目標へ近づくほど高い。歩兵は占領、ほかは得意な敵と指令所をめざす
  function pulls(G, T, u){
    const d = def(u), cat = d.cat, goals = [];
    if(d.captures) for(const c of T.takes){
      const key = c.r * G.w + c.q, me = distances(G, cat, c)[u.r * G.w + u.q], on = unitAt(G, c.q, c.r);
      if(on && on.side === u.side && on !== u && def(on).captures) continue; // もう誰かが占領中
      const rival = T.mine.filter((e) => e !== u && def(e).captures && distances(G, catOf(e), c)[e.r * G.w + e.q] < me).length;
      goals.push([c, (c.f === 'hq' ? 46 : (c.owner < 0 ? 38 : 36) + incomeOf(c) / 125 + capacityOf(c) * 0.6) - rival * 14, key]);
    }
    for(const e of T.foes){ const m = d.vs[catOf(e)]; if(m) goals.push([at(G, e.q, e.r), (d.captures ? 4 : 18) + m * 10 + (T.ownHq && dist(e, T.ownHq) <= 4 ? 14 : 0)]); }
    if(T.foeHq && cat !== 'N') goals.push([T.foeHq, d.captures ? 30 : 24]);
    if(u.hp < 45) for(const c of facilities(G, u.side)) if(D.facility[c.f].makes.includes(cat)) goals.push([c, 52]);
    const fs = goals.map(([c, w]) => [distances(G, cat, c), w]), want = d.range[1];
    return (key) => { let best = -999; for(const [f, w] of fs){ const v = w - A.step * Math.max(0, f[key] - (d.still ? want - 1 : 0)); if(v > best) best = v; } return best; };
  }
  function options(G, T, u){
    const d = def(u), pull = pulls(G, T, u), here = u.r * G.w + u.q, base = pull(here), list = [], L = T.L;
    const spots = u.moved ? [here] : [...reachable(G, u)].filter(([, v]) => v.stop).map(([k]) => k);
    for(const key of spots){
      const c = G.cells[key], ghost = { ...u, q: c.q, r: c.r, moved: u.moved || key !== here };
      let place = Math.max(-40, Math.min(40, pull(key) - base));
      const danger = (dead) => { if(!L.threat) return 0; let sum = 0; for(const e of T.foes) if(e.id !== dead && def(e).vs[d.cat] && T.threat.get(e.id).has(key)) sum += mean(G, e, ghost); return -Math.min(A.danger, sum * A.scare * L.threat * (u.hp < 50 ? 1.4 : 1)) * (sum >= u.hp ? 1.25 : 0.8) * T.fear; };
      const fear = danger(null);
      if(L.threat && !covers(T.net, u, c)) place -= A.short;
      if(u.hp < 60 && c.f && c.owner === u.side && D.facility[c.f].makes.includes(d.cat)) place += A.rest;
      if(T.ownHq && ground(u) && c === T.ownHq && T.foes.some((e) => def(e).captures && dist(e, c) <= 4)) place += 30;
      if(c.f && c.owner === u.side && D.facility[c.f].makes && u.hp >= 60) place -= 7; // 生産の邪魔をしない
      const move = key === here ? null : { type: 'MOVE', id: u.id, q: c.q, r: c.r }, add = (score, act) => list.push({ score, unit: u.id, moves: [move, act].filter(Boolean) });
      add(place + fear, { type: 'WAIT', id: u.id });
      if(d.captures && c.f && c.owner !== u.side){
        const gain = Math.ceil(D.capture.rate * u.hp / 100), done = (c.capBy === u.id && key === here ? c.cap : 0) + gain >= D.capture.need;
        add(place + fear * 0.6 + (done ? (c.f === 'hq' ? A.hqTake * 3 : A.take) : c.f === 'hq' ? A.take : A.takePart), { type: 'CAPTURE', id: u.id });
      }
      if(d.mends && !u.short && G.sides[u.side].credits >= D.mend.cost + A.reserve) for(const b of T.mine) if(b !== u && ground(b) && b.hp <= 80 && dist(ghost, b) === 1) add(place + fear + 14, { type: 'REPAIR', id: u.id, target: b.id });
      if(!(d.still && ghost.moved)) for(const e of T.foes){
        if(!canHit(ghost, e)) continue;
        const hit = Math.min(e.hp, mean(G, ghost, e)), kill = hit >= e.hp, back = !kill && canCounter(ghost, e) ? mean(G, e, ghost, { hp: e.hp - hit, factor: D.counter }) : 0, on = at(G, e.q, e.r);
        let v = A.damage * hit * (0.7 + def(e).cost / 2600) + (kill ? A.kill : 0) - A.hurt * Math.min(u.hp, back) - (back >= u.hp ? 25 : 0) + (on.capBy === e.id ? 22 : 0);
        if(T.ownHq && def(e).captures && on === T.ownHq) v += A.hqDefend; else if(T.ownHq && dist(e, T.ownHq) <= 2) v += 15;
        if(L.combo && !kill){ // 2手先まで: ほかの部隊が続けて撃てば倒せるなら、狙いを集める
          let sum = hit; for(const m of T.mine) if(m !== u && !m.acted && def(m).vs[catOf(e)] && (def(m).still ? canHit(m, e) : dist(m, e) <= power(m) + def(m).range[1])) sum += mean(G, m, e);
          if(sum >= e.hp) v += 16;
        }
        add(place * 0.6 + (L.combo && kill ? danger(e.id) : fear) + v, { type: 'ATTACK', id: u.id, target: e.id });
      }
    }
    return list;
  }
  function build(G, T){ // 投資 → 生産。1つずつ返す
    const side = T.side, s = G.sides[side], left = G.limit - G.round, used = T.mine.reduce((n, u) => n + def(u).supply, 0), cap = T.net.capacity;
    const safe = (c) => !T.foes.some((e) => dist(e, c) <= def(e).move + def(e).range[1]);
    const alarm = T.ownHq && T.foes.some((e) => dist(e, T.ownHq) <= 4);
    const invest = (kind, back) => G.cells.filter((c) => c.f === kind && !refuse(G, { type: 'UPGRADE', q: c.q, r: c.r }) && safe(c)).map((c) => [D.upgrade[c.lv], c]).filter(([cost]) => s.credits - cost >= (alarm ? 1500 : A.reserve - 250) && back(cost)).sort((a, b) => a[0] - b[0])[0];
    const pick = T.L.invest && ((used + 2 > cap && invest('plant', () => left >= 4)) || (!alarm && T.ratio > A.calm && T.mine.length >= 4 && invest('home', (cost) => cost / D.facility.home.grow.income + 3 <= left)));
    if(pick) return { type: 'UPGRADE', q: pick[1].q, r: pick[1].r };
    const spare = A.spare + Math.floor(Math.max(0, s.credits - 2500) / 1500) * 2; // 資金が余れば、補給不足を承知で増やす
    if(used >= cap + spare && !alarm) return null;
    const count = (f) => T.mine.filter(f).length, foeCost = {}; for(const e of T.foes) foeCost[catOf(e)] = (foeCost[catOf(e)] || 0) + def(e).cost * (0.4 + 0.6 * e.hp / 100);
    const total = Object.values(foeCost).reduce((a, b) => a + b, 0) || 1, takers = count((u) => def(u).captures), want = Math.min(5, 1 + Math.ceil(T.takes.length / 2.5)), sea = G.cells.some((c) => c.f === 'port');
    let best = null;
    for(const c of facilities(G, side)) for(const type of Object.keys(D.unit)){
      if(refuse(G, { type: 'PRODUCE', q: c.q, r: c.r, unit: type })) continue;
      const d = D.unit[type], same = count((u) => u.type === type);
      if(used + d.supply > cap + spare && !alarm) continue;
      let v = Object.entries(foeCost).reduce((n, [cat, cost]) => n + cost / total * d.vs[cat], 0) * d.attack / 100 * 60 + d.def * 0.25 - same * 9;
      v += d.captures ? (takers < want ? 46 : -12) + (type === 'ENG' ? (same ? -14 : -4) : 0) : 0;
      if(type === 'INT' || type === 'AA') v += (foeCost.A || 0) > 0 && !count((u) => u.type === 'INT' || u.type === 'AA') ? 18 : (foeCost.A ? 0 : -60);
      if(d.cat === 'N') v += sea && (foeCost.N || 0) > 0 ? 4 : -14;
      if(type === 'ART') v -= 6;
      if(alarm && T.ownHq) v += 12 - dist(c, T.ownHq) * 2;
      v += Math.min(0, (s.credits - d.cost) / 400);
      if(!best || v > best.v) best = { v, cmd: { type: 'PRODUCE', q: c.q, r: c.r, unit: type } };
    }
    return best && best.v > 8 ? best.cmd : null;
  }
  // CPUの次の命令（続けて実行する1〜2個）。必ずいつか END_TURN を返す
  function think1(G){
    const side = G.turn, T = think(G, side), all = [], seen = [];
    for(const u of T.mine) if(!u.acted) seen.push(...options(G, T, u));
    if(seen.length){
      const top = T.L.top, r = new Random(G.aiRng); // 僅差の手は気分で選ぶ（毎回同じ展開にしない）
      for(const e of seen) e.score += r.next() * T.L.mood;
      seen.sort((a, b) => b.score - a.score || a.unit - b.unit); let pick = seen; if(top > 1){ const had = new Map(); pick = seen.filter((e) => { had.set(e.unit, (had.get(e.unit) || 0) + 1); return had.get(e.unit) <= top; }).filter((e, i, l) => e.unit === l[0].unit); } // やさしいは、選んだ部隊の上位3手からくじ引き
      const n = top > 1 ? r.int(0, pick.length - 1) : 0; const idle = T.L.lazy && r.next() < T.L.lazy; G.aiRng = r.a;
      if(idle) return [{ type: 'WAIT', id: pick[n].unit }]; // やさしいは、ときどき何もしない
      return pick[n].moves;
    }
    return [build(G, T) || { type: 'END_TURN' }];
  }
  function cpuStep(G){ const done = []; for(const cmd of think1(G)){ const r = apply(G, cmd); if(r.error) throw new Error(`CPUの命令がだめでした: ${r.error} ${JSON.stringify(cmd)}`); done.push({ cmd, r }); if(G.phase !== 'PLAY' || r.died) break; } return done; }

  /* ---------- 点数と保存 ---------- */
  // 歴代トップ10用。勝ったときだけ。早く、大きく、少ない損で勝つほど高い
  function score(G, side = 0){
    if(!G.result || G.result.winner !== side) return 0;
    const s = G.sides[side], i = MAPS.findIndex((m) => m.id === G.mapId);
    return Math.max(1, Math.round((3000 * (i + 1) + (G.limit - G.result.round) * 250 + (G.result.why === 'rounds' ? 0 : 1500) + G.result.left[side].facilities * 200 + s.kills * 100 - s.losses * 60) * D.level[G.level].rank));
  }
  function check(G){ // 保存データの検査。正しければ null
    try{
      const m = mapOf(G); if(G.schemaVersion !== D.schemaVersion || !m || G.w !== m.w || G.h !== m.h || !D.level[G.level]) return '版か地図が違います';
      if(!Number.isInteger(G.rng) || !Number.isInteger(G.aiRng) || ![0, 1].includes(G.turn) || !['PLAY', 'OVER'].includes(G.phase) || (G.phase === 'OVER') !== !!G.result || !Number.isInteger(G.round) || G.round < 1 || G.round > G.limit || G.limit !== m.rounds) return '進み具合が正しくありません';
      if(G.sides.length !== 2 || G.sides.some((s) => !Number.isInteger(s.credits) || s.credits < 0)) return '資金が正しくありません';
      if(G.cells.length !== G.w * G.h || G.cells.some((c, i) => c.q !== i % G.w || c.r !== Math.floor(i / G.w) || !D.terrain[c.t] || (c.f && !D.facility[c.f]) || ![-1, 0, 1].includes(c.owner) || !(c.lv >= 1 && c.lv <= 3))) return '地図が正しくありません';
      const spots = new Set(), ids = new Set();
      for(const u of G.units){ const c = at(G, u.q, u.r); if(!Object.hasOwn(D.unit, u.type) || !c || !stepCost(c, catOf(u)) || !(u.hp > 0 && u.hp <= 100) || spots.has(c) || ids.has(u.id) || ![0, 1].includes(u.side)) return '部隊が正しくありません'; spots.add(c); ids.add(u.id); }
      return Array.isArray(G.log) ? null : '記録がありません';
    }catch{ return '中身が足りません'; }
  }
  return { D, MAPS, newGame, at, unitAt, byId, def, catOf, ground, dist, around, stepCost, facilities, army, network, forecast, covers, capacityOf, incomeOf, reachable, pathTo, power, cover, damage, canHit, canCounter, preview, refuse, apply, actionsOf, points, threats, think: think1, cpuStep, score, check, spawn, other };
})();
if(typeof module !== 'undefined') module.exports = HarborCore;
