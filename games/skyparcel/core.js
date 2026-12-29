/* SKY PARCEL の中身。毎秒60回の固定きざみ。生成側の検証と本番で同じ fly() を使う。 */
const SkyCore = (() => {
  const Random = typeof NazoRandom !== 'undefined' ? NazoRandom : require('../common/random.js');
  const HZ = 60;
  const CONFIG = Object.freeze({
    width: 360, height: 640, planeX: 100, startY: 320, top: 80, bottom: 560, radius: 11,
    gravity: 720, minLift: 170, addLift: 150, chargeTicks: 0.45 * HZ, lockTicks: 0.12 * HZ, maxUp: 320, maxDown: 250,
    hp: 3, wallSafe: 0.5 * HZ, wallLeave: 12, perfect: 18, epsilon: 1e-5,
    score: 100, perfectScore: 150, comboScore: 25, comboMax: 8, healEvery: 5, ramp: 5,
    firstGate: 330, lessons: [320, 300, 340], ahead: 260 + 3 * 260, meters: 20,
    chunk: 3, tries: 20, decision: 6, maxStates: 600, minRoutes: 40, searchMargin: 4, steep: 0.6,
    tiers: [
      { from: 0, speed: 120, open: 176, gap: [230, 260], shift: 45, wind: null },
      { from: 15, speed: 145, open: 156, gap: [220, 250], shift: 65, wind: null },
      { from: 40, speed: 165, open: 136, gap: [210, 240], shift: 85, wind: { rate: 0.3, power: 120 } },
      { from: 75, speed: 185, open: 116, gap: [200, 230], shift: 100, wind: { rate: 0.5, power: 200 } },
      { from: 120, speed: 200, open: 96, gap: [200, 240], shift: 110, wind: { rate: 0.5, power: 200 } }
    ]
  });
  const C = CONFIG, LOW = C.top + C.radius, HIGH = C.bottom - C.radius;

  function tierIndex(tick){ let i = C.tiers.length - 1; while(tick < C.tiers[i].from * HZ) i--; return i; }
  function speedAt(tick){
    const i = tierIndex(tick), t = C.tiers[i];
    if(!i) return t.speed;
    return C.tiers[i - 1].speed + (t.speed - C.tiers[i - 1].speed) * Math.min(1, (tick - t.from * HZ) / (C.ramp * HZ));
  }
  const table = [0]; // 進んだ距離。時刻だけで決まる
  function distanceAt(tick){
    while(table.length <= tick) table.push(table[table.length - 1] + speedAt(table.length - 1) / HZ);
    return table[tick];
  }

  // 機体を1きざみ動かす。q: { y, vy, held(押し始めた時刻か null), released(最後に離した時刻) }
  function fly(q, tick, press, release, wind){
    let lift = null;
    if(press && q.held === null && tick - q.released >= C.lockTicks) q.held = tick;
    if(release && q.held !== null){
      lift = Math.min(1, (tick - q.held) / C.chargeTicks);
      q.vy = -(C.minLift + C.addLift * lift); q.held = null; q.released = tick;
    }
    const vy = lift === null ? null : q.vy;
    q.vy = Math.max(-C.maxUp, Math.min(C.maxDown, q.vy + (C.gravity + wind) / HZ));
    q.y += q.vy / HZ;
    return vy;
  }
  const windAt = (winds, x) => { for(const w of winds) if(x >= w.x && x < w.x + w.width) return w.power; return 0; };
  const judge = (gate, y) => {
    const off = Math.abs(y - gate.y), half = gate.open / 2 - C.radius;
    return off > half + C.epsilon ? 'miss' : off <= Math.min(C.perfect, half) + C.epsilon ? 'perfect' : 'good';
  };

  /* ---------- コース生成 ----------
     門を3つずつ作り、「直前までの門を全部通ってきた状態」から3つとも通れる道があるものだけを使う。 */
  function createCourse(seed, tick0 = 0){
    const start = { y: C.startY, vy: 0, held: null, released: -1000 };
    const course = {
      seed, random: new Random(Random.mix(seed, tick0)), gates: [], winds: [], chunks: 0, failed: 0, rescued: 0, dead: false,
      tick: tick0, states: [start], lastX: distanceAt(tick0), lastY: C.startY, moves: [], lesson: tick0 === 0, job: null, proof: null
    };
    // 1つぶんの仕事を少しずつ進める（描画を止めないため）。結果は分け方によらない
    course.work = () => { if(course.dead) return; course.job = course.job || build(course); if(course.job.next().done) course.job = null; };
    course.next = () => { do course.work(); while(course.job); };
    return course;
  }
  function propose(course, rescue){
    const r = course.random, gates = [], winds = [];
    let x = course.lastX, y = course.lastY, tick = course.tick, moves = course.moves;
    for(let i = 0; i < C.chunk; i++){
      const first = !course.gates.length && !gates.length;
      while(distanceAt(tick) < x + 200) tick++;
      const tier = C.tiers[tierIndex(tick)];
      let gap, open, to;
      if(course.lesson){ gap = first ? C.firstGate : 250; open = 176; to = C.lessons[i]; }
      else if(rescue){ gap = 260; open = 176; to = Math.max(C.top + 88, Math.min(C.bottom - 88, y)); }
      else{
        gap = first ? C.firstGate : r.int(...tier.gap); open = tier.open;
        for(let n = 0; ; n++){
          const d = r.range(-tier.shift, tier.shift);
          to = Math.round(Math.max(C.top + open / 2, Math.min(C.bottom - open / 2, y + d)));
          const steep = Math.abs(to - y) > tier.shift * C.steep ? Math.sign(to - y) : 0; // 急な上り下りを3連続させない
          if(n > 20 || !steep || !(moves.length === 2 && moves.every((m) => m === steep))){ moves = [...moves, steep].slice(-2); break; }
        }
        if(tier.wind && r.next() < tier.wind.rate){
          const width = r.int(100, 150);
          winds.push({ x: Math.round(x + 20 + r.next() * (gap - 40 - width)), width, power: r.next() < 0.5 ? -tier.wind.power : tier.wind.power });
        }
      }
      x = Math.round(x + gap); y = to;
      gates.push({ x, y, open, tier: tierIndex(tick), state: 'ahead' });
    }
    return { gates, winds, moves, x, y };
  }
  function* explore(course, p){ // 通れた状態の一覧と終わりの時刻。通れなければ null
    let states = course.states.map((s) => ({ ...s, parent: null })), k = course.tick, g = 0;
    while(g < p.gates.length){
      const next = new Map(), steps = [];
      for(let i = 0; i < C.decision; i++){
        const x0 = distanceAt(k + i), x1 = distanceAt(k + i + 1);
        steps.push([windAt(p.winds, x0), p.gates.filter((e) => x0 < e.x && x1 >= e.x).map((e) => [(e.x - x0) / (x1 - x0), e.y, e.open / 2 - C.radius - C.searchMargin])]);
      }
      for(const s of states){
        const ready = s.held === null && k - s.released >= C.lockTicks;
        for(const [press, release] of s.held !== null ? [[0, 0], [0, 1]] : ready ? [[0, 0], [1, 0], [1, 1]] : [[0, 0]]){
          const q = { y: s.y, vy: s.vy, held: s.held, released: s.released, parent: s, act: press || release ? [k, press, release] : null };
          let ok = true;
          for(let i = 0; ok && i < C.decision; i++){
            const before = q.y;
            fly(q, k + i, press && !i, release && !i, steps[i][0]);
            if(q.y <= LOW || q.y >= HIGH) ok = false;
            for(const [at, y, half] of steps[i][1]) if(Math.abs(before + (q.y - before) * at - y) > half) ok = false;
          }
          if(!ok) continue;
          const t = k + C.decision;
          const key = `${Math.round(q.y / 8)}/${Math.round(q.vy / 20)}/${q.held === null ? (t - q.released >= C.lockTicks ? 'a' : 'b') : Math.min(5, Math.round((t - q.held) / 6))}`;
          if(!next.has(key)) next.set(key, q);
        }
      }
      states = [...next.values()];
      if(!states.length) return null;
      if(states.length > C.maxStates){ const n = states.length / C.maxStates; states = Array.from({ length: C.maxStates }, (_, i) => states[Math.floor(i * n)]); }
      k += C.decision;
      while(g < p.gates.length && distanceAt(k) >= p.gates[g].x) g++;
      yield;
    }
    return states.length >= C.minRoutes ? { states, tick: k } : null;
  }
  function* build(course){
    for(let i = 0; i <= C.tries; i++){
      const rescue = i === C.tries, p = propose(course, rescue), found = yield* explore(course, p);
      if(!found){ course.failed++; continue; }
      if(rescue) course.rescued++;
      const plan = []; let s = found.states[found.states.length >> 1];
      for(; s.parent; s = s.parent) if(s.act) plan.unshift(s.act);
      course.proof = { from: course.tick, start: { y: s.y, vy: s.vy, held: s.held, released: s.released }, plan, gates: p.gates, winds: p.winds, to: found.tick };
      course.gates.push(...p.gates); course.winds.push(...p.winds); course.chunks++;
      Object.assign(course, { tick: found.tick, states: found.states.map(({ y, vy, held, released }) => ({ y, vy, held, released })), lastX: p.x, lastY: p.y, moves: p.moves, lesson: false });
      return;
    }
    course.dead = true;
  }

  /* ---------- 進行 ---------- */
  function createSim(seed, course = createCourse(seed)){
    const s = {
      seed, course, tick: 0, x: 0, q: { y: C.startY, vy: 0, held: null, released: -1000 },
      hp: C.hp, score: 0, combo: 0, bestCombo: 0, passed: 0, delivered: 0, perfects: 0, wall: null, wallSafe: 0, causes: [], over: false, broken: false, events: []
    };
    supply(s); return s;
  }
  function supply(s){ while(!s.course.dead && s.course.lastX < s.x + C.ahead) s.course.next(); }
  const emit = (s, type, extra) => s.events.push({ type, tick: s.tick, ...extra });
  const scoreOf = (combo) => C.perfectScore + C.comboScore * Math.min(combo - 1, C.comboMax);

  // inputs: 'press' 'release' 'cancel' を起きた順に
  function step(s, inputs = []){
    s.events.length = 0;
    if(s.over) return s;
    const q = s.q;
    let press = false, release = false;
    for(const i of inputs){
      if(i === 'press') press = true;
      else if(i === 'release') release = true;
      else{ press = release = false; q.held = null; }
    }
    const before = q.y, x0 = distanceAt(s.tick), wasHeld = q.held;
    const vy = fly(q, s.tick, press, release, windAt(s.course.winds, x0));
    if(wasHeld === null && press && q.held !== null) emit(s, 'charge');
    if(vy !== null) emit(s, 'release', { vy });
    s.tick++; s.x = distanceAt(s.tick);

    let damage = false; const causes = [];
    if(q.y <= LOW){ q.y = LOW; q.vy = Math.max(0, q.vy); }
    if(q.y >= HIGH){ q.y = HIGH; q.vy = Math.min(0, q.vy); }
    const side = q.y === LOW ? 'top' : q.y === HIGH ? 'bottom' : null;
    if(side && s.wall !== side){
      s.wall = side;
      if(s.tick >= s.wallSafe){ damage = true; causes.push(side === 'top' ? '上の境界に接触' : '下の境界に接触'); s.combo = 0; s.wallSafe = s.tick + C.wallSafe; }
    }else if(s.wall && (s.wall === 'top' ? q.y - LOW : HIGH - q.y) >= C.wallLeave) s.wall = null;

    for(const gate of s.course.gates){
      if(gate.state !== 'ahead' || !(x0 < gate.x && s.x >= gate.x)) continue;
      const y = before + (q.y - before) * (gate.x - x0) / (s.x - x0);
      gate.state = judge(gate, y); s.passed++;
      if(gate.state === 'miss'){ causes.push('配送ミス'); s.combo = 0; damage = true; emit(s, 'miss', { gate, y }); continue; }
      s.delivered++;
      if(gate.state === 'perfect') s.perfects++;
      if(gate.state === 'perfect' && !damage){
        s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo);
        const gain = scoreOf(s.combo); s.score += gain; emit(s, 'perfect', { gain, y });
        if(s.combo % C.healEvery === 0){ if(s.hp < C.hp) emit(s, 'heal'); s.hp = Math.min(C.hp, s.hp + 1); }
      }else{ s.combo = 0; s.score += C.score; emit(s, 'good', { gain: C.score, y }); }
    }
    if(damage){ s.hp--; s.causes = causes; emit(s, 'damage', { causes }); }
    if(s.hp <= 0){ s.over = true; emit(s, 'over'); return s; }
    if(s.course.dead && s.x > s.course.lastX + 50){ s.over = s.broken = true; s.causes = ['コースを作れませんでした']; emit(s, 'over'); return s; }
    supply(s);
    if(s.course.gates.length > 30){ s.course.gates = s.course.gates.filter((e) => e.x > s.x - 200); s.course.winds = s.course.winds.filter((w) => w.x + w.width > s.x - 200); }
    return s;
  }
  // 同点なら、配送数、距離の順で比べる
  const better = (a, b) => a.score !== b.score ? a.score > b.score : a.deliveries !== b.deliveries ? a.deliveries > b.deliveries : a.distancePx > b.distancePx;

  return { CONFIG, HZ, LOW, HIGH, tierIndex, speedAt, distanceAt, fly, windAt, judge, createCourse, createSim, step, better };
})();
if(typeof module !== 'undefined') module.exports = SkyCore;
