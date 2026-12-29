/* PULSE COURIER の中身（設定値・コース生成・到達検証・物理・得点）。
   画面には一切触らないので、ブラウザでも Node でも同じ結果になる。 */
const PulseCore = (() => {
  const CONFIG = Object.freeze({
    version: 1, seed: 20261229,
    width: 960, height: 540, top: 45, bottom: 495,
    rate: 120, duration: 60,
    droneX: 192, startY: 270, radius: 10,
    gravity: 680, maxVy: 285,
    speed: [[0, 250], [10, 265], [25, 300], [45, 345], [60, 390]],
    stages: [ // until: この秒まで / interval: 区間の間隔 / gap: 安全な空間
      { until: 10, interval: 2.4, gap: 240 }, { until: 25, interval: 2.1, gap: 205 },
      { until: 45, interval: 1.8, gap: 165 }, { until: 60, interval: 1.6, gap: 140 }
    ],
    firstArrival: 3.4, lastArrival: 58.4, branchFrom: 15, movingFrom: 30,
    minGap: 126, movePeriod: 3, moveMax: 30,
    beaconRadius: 13, missBehind: 40, repairEvery: 3,
    shields: 2, invincible: 1,
    scorePerSecond: 10, scoreBeacon: 100, scoreFinish: 500, scoreShield: 100,
    margin: 5, decision: 12, attempts: 24, minRoutes: 12
  });
  const C = CONFIG;
  const DT = 1 / C.rate;
  const STEPS = C.duration * C.rate;

  /* ---------- 時間と距離 ---------- */
  // 速度は折れ線。距離はその積分なので、フレームレートで変わらない。
  function distance(t){
    let sum = 0;
    for(let i = 1; i < C.speed.length; i++){
      const [t0, v0] = C.speed[i - 1], [t1, v1] = C.speed[i];
      const d = (i === C.speed.length - 1 ? t : Math.min(t, t1)) - t0;
      if(d <= 0) break;
      sum += v0 * d + (v1 - v0) / (t1 - t0) * d * d / 2;
    }
    return sum;
  }
  const stageAt = (t) => C.stages.find((s) => t < s.until) || C.stages[C.stages.length - 1];
  const screenX = (x, t) => x - distance(t);

  // 三角関数は環境で末尾の桁が違うことがあるので、四則だけの波を使う（-1〜1）
  function wave(p){
    p -= Math.floor(p);
    return p < 0.5 ? 16 * p * (0.5 - p) : -16 * (p - 0.5) * (1 - p);
  }
  const obstacleY = (o, t) => o.amp ? o.y + o.amp * wave(t / C.movePeriod + o.phase) : o.y;

  // 円と矩形。矩形上の最も近い点までの距離で見る。
  function touches(cx, cy, r, x, y, w, h){
    const dx = cx - Math.max(x, Math.min(cx, x + w));
    const dy = cy - Math.max(y, Math.min(cy, y + h));
    return dx * dx + dy * dy <= r * r;
  }

  function random(seed){ // mulberry32
    let a = seed | 0;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- 到達検証 ----------
     0.1秒ごとに「反転する／しない」を全部試し、同じような状態はまとめる。
     まとめた代表は実際に到達した状態そのものなので、見つかった道は本当に通れる。
     判定は本番より margin(5px) 厳しくする。 */
  const Y_CELL = 6, V_CELL = 30;
  const cellOf = (y, v, g) => (Math.round(y / Y_CELL) * 32 + Math.round((v + C.maxVy) / V_CELL)) * 2 + (g > 0 ? 1 : 0);
  const startSet = () => [{ y: C.startY, v: 0, g: 1, got: 0, parent: null, flip: false }];

  // k0〜k1（0.1秒単位）まで進めた状態の集まり。got は取ったビーコンの数。
  function spread(states, k0, k1, obstacles, beacons, keepBest = false){
    const r = C.radius + C.margin, reach = C.beaconRadius + C.radius - C.margin;
    for(let k = k0; k < k1 && states.length; k++){
      const frames = [];
      for(let i = 1; i <= C.decision; i++){
        const t = (k * C.decision + i) * DT, d = distance(t);
        const near = [];
        for(const o of obstacles){
          const x = o.x - d;
          if(x <= C.droneX + r && x + o.w >= C.droneX - r) near.push([x, obstacleY(o, t), o.w, o.h]);
        }
        const items = [];
        for(const b of beacons) if(Math.abs(b.x - d - C.droneX) < reach) items.push([b.x - d - C.droneX, b.y, b.bit]);
        frames.push([near, items]);
      }
      const next = new Map();
      for(const s of states) for(let flip = 0; flip < 2; flip++){
        const g = flip ? -s.g : s.g;
        let { y, v, got } = s, last = s.last || 0, alive = true;
        for(let i = 0; alive && i < frames.length; i++){
          v = Math.max(-C.maxVy, Math.min(C.maxVy, v + g * C.gravity * DT));
          y += v * DT;
          if(y < C.top + r || y > C.bottom - r){ alive = false; break; }
          for(const [x, oy, w, h] of frames[i][0]) if(touches(C.droneX, y, r, x, oy, w, h)){ alive = false; break; }
          for(const [dx, by, bit] of frames[i][1]) if(bit > last && dx * dx + (y - by) * (y - by) < reach * reach){ last = bit; got++; }
        }
        if(!alive) continue;
        const key = cellOf(y, v, g) * 2 + (keepBest ? 0 : Math.min(1, got));
        const old = next.get(key);
        if(!old || (keepBest && got > old.got)) next.set(key, { y, v, g, got, last, flip: !!flip, parent: keepBest ? s : null });
      }
      states = [...next.values()];
    }
    return states;
  }

  /* ---------- コース生成 ---------- */
  const lerp = (a, b, p) => a + (b - a) * p;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 区間の候補を1つ作る。ease が 1 に近いほど、前の道とのずれが小さく易しい。
  function propose(rand, index, t, previous, ease){
    const stage = stageAt(t), gap = stage.gap, X = distance(t) + C.droneX;
    const pick = (list) => list[Math.floor(rand() * list.length)];
    const pool = ['top', 'bottom', 'pair'];
    if(t >= C.branchFrom) pool.push('branch', 'branch');
    if(t >= 25) pool.push('pair');
    if(t >= C.movingFrom) pool.push('moving', 'moving');
    const type = ease > 0.8 ? 'pair' : pick(pool);
    const obstacles = [];
    const add = (kind, w, y, h, extra) => obstacles.push({
      id: `${index}${'abc'[obstacles.length]}`, kind, x: Math.round(X - w / 2), w: Math.round(w), y: Math.round(y), h: Math.round(h), amp: 0, phase: 0, ...extra
    });
    const w = lerp(60, 100, rand());
    let low, high; // 安全な空間の上端と下端
    if(type === 'top' || type === 'bottom'){
      const size = gap + rand() * 30;
      if(type === 'top'){ low = C.bottom - size; high = C.bottom; add('top', w, C.top, low - C.top); }
      else{ low = C.top; high = C.top + size; add('bottom', w, high, C.bottom - high); }
    }else if(type === 'pair'){
      const shift = 170 * (1 - ease), half = gap / 2;
      const center = clamp(previous + (rand() * 2 - 1) * shift, C.top + 30 + half, C.bottom - 30 - half);
      low = center - half; high = center + half;
      add('top', w, C.top, low - C.top); add('bottom', w, high, C.bottom - high);
    }else if(type === 'branch'){
      const cw = lerp(50, 75, rand()), ch = lerp(80, 110, rand()), cy = 270 + (rand() * 2 - 1) * 25;
      add('branch', cw, cy - ch / 2, ch);
      if(rand() < 0.5){ low = C.top; high = cy - ch / 2; }else{ low = cy + ch / 2; high = C.bottom; }
    }else{
      const device = lerp(40, 110, rand()), amp = Math.round(lerp(18, C.moveMax, rand())), size = 60;
      const phase = Math.round(rand() * 1000) / 1000;
      if(rand() < 0.5){
        high = C.bottom - device; low = high - gap;
        add('bottom', w, high, device); add('moving', 60, low - amp - size, size, { amp, phase });
      }else{
        low = C.top + device; high = low + gap;
        add('top', w, C.top, device); add('moving', 60, high + amp, size, { amp, phase });
      }
    }
    const center = (low + high) / 2;
    const repair = index % C.repairEvery === C.repairEvery - 1;
    let bt = t, by = center;
    if(index >= 2 && !repair && ease < 0.8){
      if(rand() < 0.55) by = center + (rand() * 2 - 1) * ((high - low) / 2 - 26); // 壁ぎわ
      else{ bt = t + stage.interval * lerp(0.36, 0.46, rand()); by = lerp(85, 455, rand()); } // 寄り道
    }
    const beacon = { id: `b${index}`, x: Math.round(distance(bt) + C.droneX), y: Math.round(by), repair };
    return { index, t: Math.round(t * 1000) / 1000, type, center, end: Math.max(t + 0.35, bt + 0.12), obstacles, beacon };
  }

  function generate(seed = C.seed){
    const rand = random(seed);
    const sections = [];
    let t = C.firstArrival, previous = C.startY, k = 0, all = startSet(), pending = [], retries = 0;
    while(t <= C.lastArrival){
      let done = false;
      for(let attempt = 0; attempt < C.attempts && !done; attempt++){
        const s = propose(rand, sections.length, t, previous, attempt / (C.attempts - 1));
        const k1 = Math.ceil(s.end * C.rate / C.decision);
        const reached = spread(all, k, k1, s.obstacles, [{ ...s.beacon, bit: 1 }]);
        const got = reached.filter((x) => x.got);
        // 直近3つのビーコンを取った人も、その先を生き残れること
        const kept = pending.map((set) => spread(set, k, k1, s.obstacles, []));
        if(got.length < C.minRoutes || kept.some((set) => !set.length)){ retries++; continue; }
        const clean = (set) => {
          const seen = new Map();
          for(const x of set) seen.set(cellOf(x.y, x.v, x.g), { ...x, got: 0, last: 0 });
          return [...seen.values()];
        };
        all = clean(reached); pending = [...kept, clean(got)].slice(-3); k = k1; previous = s.center;
        const { end, center, ...section } = s;
        sections.push(section); done = true;
      }
      if(!done) t += 0.4; // どうしても作れなければ間隔を広げる
      else t += stageAt(t).interval;
    }
    return { seed, version: C.version, retries, sections };
  }

  const obstaclesOf = (course) => course.sections.flatMap((s) => s.obstacles);
  const beaconsOf = (course) => course.sections.map((s, i) => ({ ...s.beacon, bit: i + 1 }));

  // 全区間を通した検証。無傷で完走でき、どのビーコンも「取ってから完走」できるか。
  function verify(course){
    const obstacles = obstaclesOf(course), end = C.duration * C.rate / C.decision, broken = [];
    const survivors = spread(startSet(), 0, end, obstacles, []).length;
    for(const b of beaconsOf(course)){
      const tb = course.sections[b.bit - 1].t + 1.2, k = Math.min(end, Math.ceil(tb * C.rate / C.decision));
      const got = spread(startSet(), 0, k, obstacles, [{ ...b, bit: 1 }]).filter((s) => s.got);
      if(!spread(got, k, end, obstacles, []).length) broken.push(b.id);
    }
    return { ok: survivors > 0 && !broken.length, survivors, broken };
  }

  // ビーコンをできるだけ多く取って完走する入力（反転するステップ番号の一覧）
  function solve(course){
    const end = C.duration * C.rate / C.decision;
    const finals = spread(startSet(), 0, end, obstaclesOf(course), beaconsOf(course), true);
    let s = finals.reduce((a, b) => b.got > a.got ? b : a);
    const flips = [], got = s.got;
    for(let k = end - 1; s.parent; k--, s = s.parent) if(s.flip) flips.unshift(k * C.decision);
    return { flips, got };
  }

  /* ---------- 得点 ---------- */
  const multiplier = (combo) => combo >= 5 ? 2 : combo >= 3 ? 1.5 : 1;

  /* ---------- シミュレーション ---------- */
  function createSim(course){
    const obstacles = obstaclesOf(course);
    const beacons = beaconsOf(course).map((b) => ({ ...b, state: 'ahead' }));
    return {
      n: 0, y: C.startY, prevY: C.startY, vy: 0, g: 1,
      shield: C.shields, safeUntil: 0, touching: new Set(),
      combo: 0, maxCombo: 0, collected: 0, arrived: 0, points: 0,
      status: 'playing', cause: '', obstacles, beacons, events: [], log: []
    };
  }
  const timeOf = (s) => s.n * DT;
  const scoreOf = (s) => {
    let total = timeOf(s) * C.scorePerSecond + s.points;
    if(s.status === 'complete') total += C.scoreFinish + s.shield * C.scoreShield;
    return Math.floor(total + 1e-6);
  };

  // 1ステップ（1/120秒）進める。順番は仕様8章: 衝突 → 生存確認 → 回収 → 完走
  function step(s, flips = 0){
    s.events.length = 0;
    if(s.status !== 'playing') return s;
    for(let i = 0; i < flips; i++){ s.g = -s.g; s.log.push(s.n); s.events.push({ type: 'flip' }); }
    s.n++;
    const t = timeOf(s), d = distance(t);
    s.prevY = s.y;
    s.vy = clamp(s.vy + s.g * C.gravity * DT, -C.maxVy, C.maxVy);
    s.y += s.vy * DT;

    const now = new Set();
    if(s.y <= C.top + C.radius){ s.y = C.top + C.radius; s.vy = Math.max(0, s.vy); now.add('top'); }
    if(s.y >= C.bottom - C.radius){ s.y = C.bottom - C.radius; s.vy = Math.min(0, s.vy); now.add('bottom'); }
    for(const o of s.obstacles){
      const x = o.x - d;
      if(x > C.droneX + C.radius || x + o.w < C.droneX - C.radius) continue;
      if(touches(C.droneX, s.y, C.radius, x, obstacleY(o, t), o.w, o.h)) now.add(o.id);
    }
    // 触れた瞬間だけが被弾。離れるまでは同じものから二度と受けない。
    for(const id of now){
      if(s.touching.has(id) || s.n < s.safeUntil) continue;
      s.shield--; s.combo = 0; s.safeUntil = s.n + C.invincible * C.rate;
      s.cause = id === 'top' || id === 'bottom' ? 'boundary' : 'obstacle';
      s.events.push({ type: 'hit', cause: s.cause });
    }
    s.touching = now;
    if(s.shield <= 0){ s.status = 'failed'; s.events.push({ type: 'fail' }); return s; }

    for(const b of s.beacons){
      if(b.state === 'got' || b.state === 'missed') continue;
      const dx = b.x - d - C.droneX, reach = C.radius + C.beaconRadius;
      if(dx > reach) break;
      if(b.state === 'ahead'){ b.state = 'near'; s.arrived++; }
      if(dx * dx + (s.y - b.y) * (s.y - b.y) <= reach * reach){
        b.state = 'got'; s.collected++; s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo);
        const gain = C.scoreBeacon * multiplier(s.combo);
        s.points += gain;
        if(b.repair) s.shield = Math.min(C.shields, s.shield + 1);
        s.events.push({ type: 'beacon', gain, repair: b.repair, combo: s.combo, x: b.x, y: b.y });
      }else if(dx < -C.missBehind){
        b.state = 'missed';
        if(s.combo) s.events.push({ type: 'miss' });
        s.combo = 0;
      }
    }
    if(s.n >= STEPS){ s.status = 'complete'; s.events.push({ type: 'complete' }); }
    return s;
  }

  // 入力ログ（反転したステップ番号）から同じプレイを再現する
  function replay(course, log){
    const s = createSim(course);
    let i = 0;
    while(s.status === 'playing'){
      let flips = 0;
      while(log[i] === s.n){ flips++; i++; }
      step(s, flips);
    }
    return s;
  }

  return { CONFIG, DT, STEPS, distance, screenX, obstacleY, touches, generate, verify, solve, replay, createSim, step, timeOf, scoreOf, multiplier };
})();
if(typeof module !== 'undefined') module.exports = PulseCore;
