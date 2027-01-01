/* SHATTER DRIVE のルールと物理。画面には触らない。
   run（1回の挑戦。JSON にそのまま書ける）→ createStage(run) で面 W を作り、step(W, 入力) で1/120秒進む。
   同じ run と同じ入力なら必ず同じ結果。W.events は画面と音のためのお知らせで、読むだけ */
const ShatterCore = (() => {
  const node = typeof module !== 'undefined', D = node ? require('./data.js') : ShatterData, Random = node ? require('../common/random.js') : NazoRandom;
  const DT = 1 / D.hz, RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ticks = (s) => Math.round(s * D.hz);
  const lv = (W, id) => W.build[id] || 0;

  /* ---------- 挑戦 ---------- */
  function createRun({ seed = 1, level = 'normal', easy = false, stage = 1, practice = false } = {}){
    return { schemaVersion: D.schemaVersion, seed: seed | 0, level, easy, practice, stage, lives: D.lives + (easy ? D.easy.lives : 0), lost: 0, score: 0, energy: D.energy.start, build: {}, routes: {}, phase: 'STAGE', offers: [], stats: { returns: 0, perfects: 0, breaks: 0, combo: 0, chain: 0, drives: 0, time: 0 } };
  }
  const kindOf = (run, n = run.stage) => run.routes[n] || D.stages[n - 1].kind;
  function offer(run){ // 能力カード3枚
    const r = new Random(Random.mix(run.seed, run.stage, 77)), out = [], open = Object.keys(D.ability).filter((id) => (run.build[id] || 0) < D.ability[id].max && (D.ability[id].needs || []).every((n) => run.build[n]));
    const draw = (pool) => { const ranks = Object.keys(D.weights).filter((k) => pool.some((id) => D.ability[id].rare === k)); if(!ranks.length) return; let n = r.next() * ranks.reduce((s, k) => s + D.weights[k], 0), rank = ranks[ranks.length - 1]; for(const k of ranks){ n -= D.weights[k]; if(n < 0){ rank = k; break; } } const id = r.pick(pool.filter((e) => D.ability[e].rare === rank)); out.push(id); open.splice(open.indexOf(id), 1); };
    if(run.stage <= 2) draw(open.filter((id) => D.attack.includes(id))); // 最初の2回は攻撃系を必ず1枚
    else if(kindOf(run) === 'elite') draw(open.filter((id) => D.ability[id].rare !== 'normal')); // エリートのほうびはレア以上を1枚
    while(out.length < 3 && open.length) draw(open);
    for(const id of ['HEAL', 'ENERGY', 'ENERGY']) if(out.length < 3) out.push(id);
    return out;
  }
  function finishStage(run, W){ // 面が終わったら結果を run に戻す
    if(!W.result || run.phase !== 'STAGE') return;
    run.score = W.score; run.energy = W.energy; run.lives = W.lives; run.lost += W.drops;
    for(const k of ['returns', 'perfects', 'breaks', 'drives']) run.stats[k] += W.stats[k]; run.stats.time += W.tick / D.hz; for(const k of ['combo', 'chain']) run.stats[k] = Math.max(run.stats[k], W.stats[k]);
    if(W.result === 'dead') run.phase = 'OVER'; else if(run.practice) run.phase = 'PRACTICE'; else if(run.stage === D.stages.length){ run.phase = 'WIN'; if(!run.lost) run.score += D.flawless; } else{ run.phase = 'REWARD'; run.offers = offer(run); }
  }
  function choose(run, i){ // i 番のカードを取る。-1 は見送ってエネルギー
    if(run.phase !== 'REWARD' || (i !== -1 && !run.offers[i])) return false;
    const id = i < 0 ? 'ENERGY' : run.offers[i];
    if(id === 'ENERGY') run.energy = Math.min(D.energy.max, run.energy + D.energy.skip); else if(id === 'HEAL') run.lives = Math.min(D.lives + (run.easy ? D.easy.lives : 0), run.lives + 1); else run.build[id] = (run.build[id] || 0) + 1;
    run.offers = []; if([2, 6].includes(run.stage)) run.phase = 'ROUTE'; else next(run); return true;
  }
  function route(run, kind){ if(run.phase !== 'ROUTE' || !['normal', 'elite'].includes(kind)) return false; run.routes[run.stage + 1] = kind; next(run); return true; }
  function next(run){ run.stage++; run.phase = 'STAGE'; run.energy = Math.max(D.energy.start, run.energy); }
  function check(run){ // 保存データの検査。正しければ null
    try{
      if(run.schemaVersion !== D.schemaVersion || !Number.isInteger(run.seed) || !Object.hasOwn(D.level, run.level) || !(run.stage >= 1 && run.stage <= D.stages.length) || !['STAGE', 'REWARD', 'ROUTE'].includes(run.phase)) return '進み具合が正しくありません';
      if(!(run.lives >= 1 && run.lives <= 4) || !Number.isInteger(run.score) || run.score < 0 || !(run.energy >= 0 && run.energy <= D.energy.max) || !Number.isInteger(run.lost)) return '数が正しくありません';
      if(Object.entries(run.build).some(([k, v]) => !Object.hasOwn(D.ability, k) || !Number.isInteger(v) || v < 1 || v > D.ability[k].max)) return '能力が正しくありません';
      if(Object.values(run.routes).some((v) => !['normal', 'elite'].includes(v)) || !Array.isArray(run.offers) || (run.phase === 'REWARD' && run.offers.length !== 3) || run.offers.some((id) => !D.ability[id] && !['HEAL', 'ENERGY'].includes(id)) || Object.keys(createRun().stats).some((k) => !Number.isFinite(run.stats[k]))) return '選択が正しくありません';
      return null;
    }catch{ return '中身が足りません'; }
  }

  /* ---------- 面を作る ---------- */
  function validate(def){ // 面の定義のまちがい探し
    if(def.boss) return ['crucible', 'heart'].includes(def.boss) ? null : 'ボスがいない';
    if(!def.grid || !def.grid.length || def.grid.length > D.cell.rows) return '行数'; const all = def.grid.join('');
    if(def.grid.some((row) => row.length !== D.cell.cols)) return '10文字でない'; for(const c of all) if(c !== '.' && !D.legend[c]) return `知らない記号 ${c}`;
    if(![...all].some((c) => D.legend[c] && !D.block[D.legend[c]].solid)) return '壊すものがない'; for(const [x, key] of Object.entries(D.gates)) if(all.includes(x) !== all.includes(key)) return 'カギと鉄板が合わない'; return null;
  }
  const cellX = (q) => D.cell.x + q * (D.cell.w + D.cell.gap) + D.cell.w / 2, cellY = (r) => D.cell.y + r * (D.cell.h + D.cell.gap) + D.cell.h / 2;
  function add(W, type, x, y, more = {}){ const d = D.block[type], k = { id: W.blocks.length, type, x, y, w: D.cell.w, h: D.cell.h, hp: d.hp, max: d.hp, solid: !!d.solid, target: !d.solid, dead: false, ...more }; k.max = k.hp; W.blocks.push(k); return k; }
  function createStage(run){
    const def = D.stages[run.stage - 1], kind = kindOf(run), bad = validate(def); if(bad) throw new Error(bad); const L = D.level[run.level];
    const W = {
      stage: run.stage, kind, rng: Random.mix(run.seed, run.stage, 5), build: { ...run.build }, easy: run.easy, rate: L.score * (kind === 'elite' ? D.elite : 1), pace: L.speed * (run.easy ? D.easy.speed : 1), phase: 'READY', result: null, tick: 0, wait: 0, events: [], serial: 0,
      lives: run.lives, drops: 0, score: run.score, energy: run.energy, drive: 0, lock: 0, blocks: [], balls: [], queue: [], roots: new Map(), pad: { x: 640, y: D.pad.y, w: 0, h: D.pad.h, v: 0 }, combo: 0, comboAt: 0, base: 0, boost: 0, edge: 0, lance: 0, chained: 0, saves: 0, orbit: 0,
      idle: 0, plain: 0, lastBreak: 0, lastHit: 0, calm: 0, help: false, rescue: false, rescued: false, stuck: 0, boss: null, stats: { returns: 0, perfects: 0, breaks: 0, combo: 0, chain: 0, drives: 0 }
    };
    W.saves = lv(W, 'M02');
    if(def.grid){
      def.grid.forEach((row, r) => [...row].forEach((c, q) => { if(c !== '.') add(W, D.legend[c], cellX(q), cellY(r), c === 'a' || c === 'b' ? { gate: c } : D.gates[c] ? { gate: D.gates[c] } : {}); }));
      if(kind === 'elite' && def.kind !== 'elite'){ const r = new Random(Random.mix(run.seed, run.stage, 9)), plain = W.blocks.filter((k) => k.type === 'B01'), n = Math.round(W.blocks.length * 0.2); for(let i = 0; i < n && plain.length; i++){ const k = plain.splice(r.int(0, plain.length - 1), 1)[0], type = i % 2 ? 'B03' : 'B02'; Object.assign(k, { type, hp: D.block[type].hp, max: D.block[type].hp }); } } // 固いブロックを2割ふやす
      if(kind === 'normal' && def.kind === 'elite') for(const k of W.blocks) if(k.type === 'B03' || (k.type === 'B02' && k.id % 2)) Object.assign(k, { type: 'B01', hp: 1, max: 1 });
    }else (def.boss === 'crucible' ? buildCrucible : buildHeart)(W);
    ready(W); W.events = []; return W;
  }
  function buildCrucible(W){
    const core = add(W, 'CORE', 640, 234, { w: 150, h: 66, hp: D.crucible.hp }); let i = 0;
    for(let r = 0; r < 4; r++) for(let q = 0; q < 4; q++) if(r % 3 === 0 || q % 3 === 0) add(W, 'SEG', 640 + (q - 1.5) * 78, 234 + (r - 1.5) * 36, { target: false, row: r, home: { x: 640 + (q - 1.5) * 78, y: 234 + (r - 1.5) * 36 }, n: i++ });
    W.boss = { kind: 'crucible', core: core.id, phase: 1, open: false, left: 0, calm: 0, warn: 0, sway: 0, dir: 1, moved: false };
  }
  function buildHeart(W){
    const core = add(W, 'CORE', 640, 200, { w: 150, h: 66, hp: D.heart.hp }); for(const s of [-1, 1]) for(let q = 0; q < 3; q++) for(let r = 0; r < 3; r++) add(W, 'SHELL', 640 + s * (117 + q * 78), 164 + r * 36, { target: false, wing: s });
    for(let i = 0; i < 4; i++) add(W, 'NODE', 400 + i * 160, 340, { target: false, n: i, dead: true });
    W.boss = { kind: 'heart', core: core.id, phase: 1, open: false, left: 0, calm: 0, swap: 0, turn: 0, back: 0, dir: 1 };
  }
  const live = (W) => W.blocks.filter((k) => !k.dead), remain = (W) => W.blocks.reduce((n, k) => n + (k.target && !k.dead ? 1 : 0), 0);
  const note = (W, type, more) => { W.events.push({ type, ...more }); };

  function padWidth(W){ return Math.min(D.pad.maxW, D.pad.w * (1 + [0, 0.18, 0.3][lv(W, 'I02')] + (W.drive > 0 ? D.drive.wide : 0) + (W.easy ? D.easy.wide : 0))); }
  function ready(W){ W.phase = 'READY'; W.pad.w = padWidth(W); W.base = D.ball.start + D.ball.perStage * (W.stage - 1); W.boost = W.edge = W.lance = W.idle = 0; W.help = false; W.balls = [{ id: ++W.serial, main: true, x: W.pad.x, y: D.pad.y - D.pad.h / 2 - D.ball.r, vx: 0, vy: 0, r: D.ball.r, left: 0 }]; }
  const launchAngle = (W) => clamp((W.pad.x - 640) / (400 - W.pad.w / 2), -1, 1) * D.ball.launch;
  function speedOf(W, b){ if(!b.main) return D.extra.speed; const cap = W.drive > 0 ? D.ball.driveCap * (lv(W, 'M03') > 1 ? 0.9 : 1) : D.ball.cap; return Math.min(cap, W.base * W.pace * (W.boost > 0 ? D.ball.boost : 1) * (W.drive > 0 ? D.drive.speed : 1)); }
  function aimBall(W, b, deg){ const s = speedOf(W, b); b.vx = s * Math.sin(deg * RAD); b.vy = -s * Math.cos(deg * RAD); }
  const angleOf = (b) => Math.atan2(b.vx, -b.vy) / RAD; // 真上が0
  const turn = (b, deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), x = b.vx; b.vx = x * c - b.vy * s; b.vy = x * s + b.vy * c; };
  function chance(W, p){ const r = new Random(W.rng), v = r.next(); W.rng = r.a; return v < p; }

  /* ---------- 衝突 ---------- */
  // 円を (dx, dy) 動かして、四角 b に最初に触れる時刻 t(0〜1) と法線。触れなければ null
  function sweep(x, y, dx, dy, b, r){
    const hx = b.w / 2, hy = b.h / 2, px = x - b.x, py = y - b.y; if(Math.abs(px) > hx + r + Math.abs(dx) || Math.abs(py) > hy + r + Math.abs(dy)) return null;
    const cx = clamp(px, -hx, hx), cy = clamp(py, -hy, hy), ox = px - cx, oy = py - cy, d2 = ox * ox + oy * oy;
    if(d2 < r * r - 1e-6){ // もう重なっている（動く壁や板）。離れる向きなら何もしない
      let nx, ny; if(d2 > 0){ const d = Math.sqrt(d2); nx = ox / d; ny = oy / d; }else if(hx - Math.abs(px) < hy - Math.abs(py)){ nx = Math.sign(px) || 1; ny = 0; }else{ nx = 0; ny = Math.sign(py) || 1; }
      return dx * nx + dy * ny < 0 ? { t: 0, nx, ny } : null;
    }
    const X = hx + r, Y = hy + r; let t0 = 0, t1 = 1, nx = 0, ny = 0;
    for(const [p, d, h, ax] of [[px, dx, X, true], [py, dy, Y, false]]){
      if(Math.abs(d) < 1e-12){ if(Math.abs(p) >= h) return null; continue; }
      const a = (-Math.sign(d) * h - p) / d, z = (Math.sign(d) * h - p) / d; if(a > t0 || (a === t0 && !nx && !ny && a >= 0)){ t0 = a; nx = ax ? -Math.sign(d) : 0; ny = ax ? 0 : -Math.sign(d); } t1 = Math.min(t1, z); if(t0 > t1) return null;
    }
    const qx = px + dx * t0, qy = py + dy * t0;
    if(Math.abs(qx) > hx && Math.abs(qy) > hy){ // 角は丸い
      const kx = px - Math.sign(qx) * hx, ky = py - Math.sign(qy) * hy, a = dx * dx + dy * dy, h = kx * dx + ky * dy, disc = h * h - a * (kx * kx + ky * ky - r * r); if(h >= 0 || disc < 0 || !a) return null;
      const t = Math.max(0, (-h - Math.sqrt(disc)) / a); if(t > 1) return null; return { t, nx: (kx + dx * t) / r, ny: (ky + dy * t) / r };
    }
    return nx || ny ? (dx * nx + dy * ny < 0 ? { t: t0, nx, ny } : null) : null;
  }
  function firstHit(W, x, y, dx, dy, r, pad){ // 壁・ブロック・板のうち、いちばん早く当たるもの。同時なら番号の小さい方
    let best = null; const see = (h, what) => { if(h && (!best || h.t < best.t - 1e-9)) best = { ...h, ...what }; };
    if(dx < 0 && x + dx < D.left + r) see({ t: clamp((D.left + r - x) / dx, 0, 1), nx: 1, ny: 0 }, { wall: 0 }); if(dx > 0 && x + dx > D.right - r) see({ t: clamp((D.right - r - x) / dx, 0, 1), nx: -1, ny: 0 }, { wall: 1 }); if(dy < 0 && y + dy < D.top + r) see({ t: clamp((D.top + r - y) / dy, 0, 1), nx: 0, ny: 1 }, { wall: 2 });
    for(const k of W.blocks) if(!k.dead) see(sweep(x, y, dx, dy, k, r), { block: k });
    if(pad && dy > 0 && y < pad.y + 6) see(sweep(x, y, dx, dy, pad, r), { pad: true });
    return best;
  }
  function moveBall(W, b){
    let left = DT, n = 0;
    while(left > 1e-9 && !b.gone){
      if(n++ >= 8){ W.stuck++; break; } // 1刻みの反射は8回まで
      const dx = b.vx * left, dy = b.vy * left, h = firstHit(W, b.x, b.y, dx, dy, b.r, W.pad); if(!h){ b.x += dx; b.y += dy; break; }
      b.x += dx * h.t; b.y += dy * h.t; left *= 1 - h.t;
      if(h.pad){ bounce(W, b); continue; }
      const through = h.block && strike(W, b, h.block); if(through) continue;
      const d = b.vx * h.nx + b.vy * h.ny; if(d < 0){ b.vx -= 2 * d * h.nx; b.vy -= 2 * d * h.ny; }
      if(h.wall !== undefined) note(W, 'wall', { x: b.x, y: b.y });
      if(b.main) unstick(W, b);
    }
    if(b.y > D.loss) b.gone = true;
  }
  function unstick(W, b){ // 何も壊せない往復と、真横の往復をほどく
    W.idle++; const flat = Math.abs(b.vy) < 0.12 * Math.hypot(b.vx, b.vy); if(W.idle < D.rescue.idle && !flat) return;
    const r = new Random(W.rng), deg = r.range(8, 12), up = b.vy < 0 || (b.vy === 0 && r.next() < 0.5); W.rng = r.a; W.idle = 0; turn(b, flat ? (b.vx > 0 === up ? -deg : deg) : r.next() < 0.5 ? deg : -deg); W.rng = r.a; note(W, 'nudge', { x: b.x, y: b.y });
  }
  function bounce(W, b){ // 板で返す
    const p = W.pad, u = clamp((b.x - p.x) / (p.w / 2), -1, 1), top = p.y - p.h / 2; b.y = Math.min(b.y, top - b.r);
    let deg = clamp(D.pad.angle * u + D.pad.swingRate * clamp(p.v / D.pad.speed, -1, 1) * D.pad.swing, -D.pad.angle, D.pad.angle);
    if(!b.main){ aimBall(W, b, deg); return; }
    const good = isPerfect(W, u), e = D.energy; W.stats.returns++; W.base += D.ball.perReturn;
    if(good){
      W.stats.perfects++; W.edge = [1, 3, 4][lv(W, 'I03')]; W.lance = 3; W.calm = ticks(D.assist.calm); if(!lv(W, 'M03')) W.boost = ticks(D.ball.boostTime);
      const k = lv(W, 'K02'); if(k && ++W.chained >= (k > 1 ? 2 : 3)){ W.chained = 0; spawn(W, b.x, b.y - 4, deg + (deg > 0 ? -20 : 20)); }
    }
    gain(W, good ? e.perfect : e.normal);
    if(W.idle > 0 && Math.abs(deg) < 3) W.plain++; else W.plain = 0; if(W.plain >= 3){ deg += chance(W, 0.5) ? 8 : -8; W.plain = 0; } // まっすぐな往復が続いたら少しずらす
    if(W.help && !good && W.tick - W.helpFrom > ticks(D.assist.nudge)){ const to = search(W, b, deg); if(to !== null){ deg = to; W.helpFrom = W.tick; note(W, 'assist', {}); } }
    W.idle = 0; aimBall(W, b, deg); note(W, good ? 'perfect' : 'return', { x: b.x, y: top, u });
  }
  function isPerfect(W, u){ const more = [0, 0.035, 0.06, 0.085][lv(W, 'I01')], a = Math.abs(u), p = D.perfect, E = 1e-9; return a <= p.center + more + E || (a >= p.low - more - E && a <= p.high + more + E); }
  const gain = (W, n) => { W.energy = Math.min(D.energy.max, W.energy + n); };

  // 球が飛ぶ道。最初に当たる壊せるブロックを返す
  function trace(W, x, y, deg, r = D.ball.r, bounces = 3, reach = 1800){
    let vx = Math.sin(deg * RAD), vy = -Math.cos(deg * RAD), left = reach; const line = [[x, y]];
    for(let n = 0; n <= bounces && left > 1; n++){
      const h = firstHit(W, x, y, vx * left, vy * left, r, null); if(!h){ x += vx * left; y += vy * left; line.push([x, y]); break; }
      x += vx * left * h.t; y += vy * left * h.t; left *= 1 - h.t; line.push([x, y]); if(h.block && !h.block.solid) return { block: h.block, line, bounces: n };
      const d = vx * h.nx + vy * h.ny; vx -= 2 * d * h.nx; vy -= 2 * d * h.ny; if(y > D.pad.y) break;
    }
    return { block: null, line, bounces };
  }
  function search(W, b, deg){ for(let n = 0; n <= D.assist.angle; n++) for(const s of n ? [1, -1] : [1]){ const to = deg + s * n; if(Math.abs(to) > D.pad.angle) continue; const k = trace(W, b.x, b.y, to).block; if(k && k.target && k.type !== 'CORE') return to; } return null; }

  /* ---------- ダメージと連鎖 ---------- */
  const gap = (k, x, y) => Math.hypot(Math.max(0, Math.abs(k.x - x) - k.w / 2), Math.max(0, Math.abs(k.y - y) - k.h / 2));
  const near = (W, x, y, radius, max, not) => live(W).filter((k) => !k.solid && k !== not && gap(k, x, y) <= radius).sort((a, b) => gap(a, x, y) - gap(b, x, y) || a.id - b.id).slice(0, max);
  function rootOf(W){ const id = ++W.serial; W.roots.set(id, { id, hits: 0, broken: 0, core: 0 }); if(W.roots.size > 40) W.roots.delete(W.roots.keys().next().value); return W.roots.get(id); }
  function plan(W, list, damage, root, depth, how, from, delay = D.chain.delay){ for(const k of list){ if(depth > D.chain.depth || root.hits >= D.chain.hits) return; root.hits++; W.queue.push({ at: W.tick + delay, order: ++W.serial, id: k.id, damage, root, depth, how, from }); } }
  function strike(W, b, k){ // 球が当たった。壊して突き抜けるなら true
    if(k.solid){ note(W, 'clang', { x: b.x, y: b.y }); return false; }
    const root = rootOf(W), from = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
    if(!b.main){ const broke = hurt(W, k, 1, root, 1, 'extra', from); if(broke && lv(W, 'X03') && W.tick >= W.orbit){ W.orbit = W.tick + ticks(3); spawn(W, k.x, k.y, 0); } return false; }
    const armor = !!D.block[k.type].armor, driving = W.drive > 0; let n = 1;
    if(!shut(W, k)){
      if(W.edge > 0){ n++; W.edge--; } if(driving) n++; if(armor) n += lv(W, 'K01'); if(W.rescue){ n++; W.rescue = false; }
      if(W.lance > 0){ W.lance--; if(driving && k.type === 'B03' && lv(W, 'X02')) n = 999; }
    }
    const broke = hurt(W, k, n, root, 0, 'direct', from); if(broke === null) return false; W.lastHit = W.tick;
    const t = lv(W, 'T01'); let arc = [];
    if(t){ const list = near(W, k.x, k.y, 120, 2, k); if(list.length && chance(W, 0.15 + t * 0.1)){ arc = list; plan(W, arc, 1, root, 1, 'bolt', k); } }
    if(broke){
      if(driving) plan(W, near(W, k.x, k.y, D.drive.radius, D.drive.targets, k), 1, root, 1, 'wave', k);
      const f = lv(W, 'F02'); if(f){ const list = near(W, k.x, k.y, 90, 1, k); if(list.length && chance(W, 0.1 + f * 0.1)) plan(W, list, 1, root, 1, 'fire', k); }
      if(lv(W, 'X01')) for(const a of arc) plan(W, near(W, a.x, a.y, 40, 3, a), 1, root, 2, 'fire', a, D.chain.delay * 2);
    }else if(lv(W, 'F03')) plan(W, [k], 1, root, 1, 'burn', k, ticks(lv(W, 'F03') > 1 ? 0.5 : 1));
    return broke && driving;
  }
  const shut = (W, k) => !!W.boss && (W.boss.calm > 0 || (k.type === 'CORE' && !W.boss.open) || (k.type === 'NODE' && !k.lit));
  // 戻り値: 壊したら true、効いたら false、効かなかったら null
  function hurt(W, k, n, root, depth, how, from){
    if(k.dead || k.solid) return null;
    if(shut(W, k)){ if(how === 'direct') note(W, 'clang', { x: from.x, y: from.y }); return null; }
    if(k.type === 'CORE' && how !== 'direct'){ n = Math.min(n, D.heart.indirect - root.core); if(n <= 0) return null; root.core += n; }
    k.hp -= n; W.idle = 0; if(k.hp > 0){ k.hit = W.tick; note(W, 'hit', { x: k.x, y: k.y, id: k.id, armor: !!D.block[k.type].armor, how }); return false; }
    destroy(W, k, root, depth, how, from); return true;
  }
  function destroy(W, k, root, depth, how, from){
    k.hp = 0; k.dead = true; root.broken++; W.stats.breaks++; W.stats.chain = Math.max(W.stats.chain, root.broken);
    W.combo = W.tick - W.comboAt <= ticks(D.combo) && W.combo ? W.combo + 1 : 1; W.comboAt = W.lastBreak = W.lastHit = W.tick; W.rescued = false; W.help = false; W.stats.combo = Math.max(W.stats.combo, W.combo);
    const points = Math.floor(D.block[k.type].score * (1 + Math.min(2, 0.05 * (W.combo - 1))) * W.rate); W.score += points; gain(W, how === 'direct' ? D.energy.direct : D.energy.other);
    note(W, 'break', { x: k.x, y: k.y, id: k.id, block: k.type, points, how, depth, combo: W.combo, chain: root.broken });
    if(k.type === 'B04'){ const r = Math.min(D.chain.maxRadius, D.blast.radius * (1 + [0, 0.2, 0.35, 0.5][lv(W, 'F01')])); note(W, 'blast', { x: k.x, y: k.y, r }); plan(W, near(W, k.x, k.y, r, D.blast.targets, k), D.blast.damage, root, depth + 1, 'blast', k); }
    if(k.type === 'B05'){ const v = from && from.vx !== undefined ? from : { vx: 0, vy: 1 }, a = Math.atan2(v.vx, v.vy) / RAD; for(const s of [-1, 1]) spawn(W, k.x, k.y, a + s * D.prism); } // 来た方へ、左右に開いて飛ぶ
    if(k.type === 'B06' || k.type === 'NODE'){ const list = near(W, k.x, k.y, D.relay.radius + [0, 60, 120][lv(W, 'T03')], 99, k).filter((e) => e.type === 'B06').slice(0, D.relay.targets); plan(W, list, 1, root, depth + 1, 'bolt', k); }
    if(k.type === 'B07') gain(W, D.energy.cell + [0, 4, 7, 10][lv(W, 'T02')]);
    if(k.type === 'B08'){ for(const e of W.blocks) if(e.solid && e.gate === k.gate) e.dead = true; note(W, 'gate', { x: k.x, y: k.y, gate: k.gate }); }
    if(W.boss) bossBreak(W, k);
  }
  function spawn(W, x, y, deg){
    if(W.balls.filter((b) => !b.main).length >= D.extra.max) return; const b = { id: ++W.serial, main: false, x, y, vx: 0, vy: 0, r: D.extra.r, left: ticks(D.extra.life) };
    if(lv(W, 'X03')){ const t = live(W).filter((k) => k.target && !shut(W, k)).sort((p, q) => gap(p, x, y) - gap(q, x, y) || p.id - q.id)[0]; if(t) deg = Math.atan2(t.x - x, y - t.y) / RAD; }
    aimBall(W, b, deg); W.balls.push(b); note(W, 'spawn', { x, y });
  }
  function runQueue(W){
    if(!W.queue.some((e) => e.at <= W.tick)) return; const due = W.queue.filter((e) => e.at <= W.tick).sort((a, b) => a.at - b.at || a.order - b.order); W.queue = W.queue.filter((e) => e.at > W.tick);
    for(const e of due){ const k = W.blocks[e.id]; if(k.dead) continue; note(W, 'arc', { how: e.how, x0: e.from.x, y0: e.from.y, x: k.x, y: k.y }); hurt(W, k, e.damage, e.root, e.depth, e.how, { x: k.x, y: k.y }); }
  }

  /* ---------- ボス ---------- */
  function bossBreak(W, k){
    const B = W.boss; if(k.type === 'CORE'){ for(const e of W.blocks) if(!e.dead){ e.dead = true; note(W, 'collapse', { x: e.x, y: e.y }); } W.queue = []; note(W, 'bossdown', { x: k.x, y: k.y }); return; }
    if(B.kind === 'crucible' && !B.open && !B.left && W.blocks.filter((e) => e.type === 'SEG' && e.dead).length >= D.crucible.need) openCore(W, D.crucible.open);
    if(B.kind === 'heart'){ if(B.phase === 1 && !B.open && W.blocks.filter((e) => e.type === 'SHELL' && e.dead && e.wing === k.wing).length >= D.heart.need) openCore(W, 0); if(k.type === 'NODE'){ openCore(W, D.heart.open); if(!W.blocks.some((e) => e.type === 'NODE' && !e.dead)) B.back = ticks(D.heart.back); } }
  }
  function openCore(W, seconds){ W.boss.open = true; W.boss.left = ticks(seconds); note(W, 'open', {}); }
  function bossStep(W){
    const B = W.boss, core = W.blocks[B.core]; if(core.dead) return; if(B.calm > 0){ B.calm--; return; }
    if(B.left > 0 && --B.left === 0){ if(B.kind === 'crucible'){ B.open = !B.open; B.left = ticks(B.open ? D.crucible.open : D.crucible.close); }else B.open = false; note(W, B.open ? 'open' : 'close', {}); }
    if(B.kind === 'crucible'){
      const c = D.crucible; if(B.phase === 1 && core.hp <= c.turn){ B.phase = 2; B.warn = ticks(c.warn); note(W, 'warn', {}); }
      if(B.warn > 0 && --B.warn === 0){ const list = W.blocks.filter((k) => k.type === 'SEG' && !k.dead); list.forEach((k, i) => { k.home = { x: 640 + (i - (list.length - 1) / 2) * 620 / Math.max(3, list.length), y: 350 + i % 2 * 54 }; }); B.moved = true; }
      B.sway += B.dir * c.speed * DT; if(Math.abs(B.sway) >= c.sway) B.dir = -Math.sign(B.sway);
      for(const k of W.blocks) if(k.type === 'SEG' && !k.dead){ const x = k.home.x + (B.moved || k.row === 3 ? B.sway : 0), y = k.home.y, d = Math.hypot(x - k.x, y - k.y), s = c.speed * 1.01 * DT; if(d <= s){ k.x = x; k.y = y; }else{ k.x += (x - k.x) / d * s; k.y += (y - k.y) / d * s; } }
      return;
    }
    const h = D.heart, nodes = W.blocks.filter((k) => k.type === 'NODE');
    if(B.phase === 1 && core.hp <= h.second){ B.phase = 2; B.calm = ticks(h.calm); B.open = false; B.left = 0; B.swap = ticks(h.swap); nodes.forEach((k) => { k.dead = false; k.hp = 1; k.lit = k.n % 2 === 0; }); note(W, 'phase', { n: 2 }); return; }
    if(B.phase === 2 && core.hp <= h.third){ B.phase = 3; B.calm = ticks(h.calm); B.open = true; B.left = 0; for(const k of W.blocks) if(k !== core && !k.dead){ k.dead = true; note(W, 'collapse', { x: k.x, y: k.y }); } note(W, 'phase', { n: 3 }); return; }
    if(B.phase === 2){
      if(B.back > 0 && --B.back === 0) nodes.slice(0, 4).filter((k) => k.n === B.turn || k.n === B.turn + 2).forEach((k) => { k.dead = false; k.hp = 1; k.lit = true; });
      if(--B.swap <= 0){ B.swap = ticks(h.swap); B.turn = 1 - B.turn; const up = nodes.filter((k) => !k.dead), any = up.some((k) => k.n % 2 === B.turn); up.forEach((k) => { k.lit = any ? k.n % 2 === B.turn : true; }); }
    }
    if(B.phase === 3){ core.x += B.dir * h.speed * DT; if(Math.abs(core.x - 640) >= h.range) B.dir = -Math.sign(core.x - 640); }
  }

  /* ---------- 1刻み ---------- */
  // input: { x: 板の行き先 | null, dir: -1〜1, launch, drive }
  function step(W, input = {}){
    W.events = []; if(W.result) return; W.tick++;
    const p = W.pad, was = p.x; p.w = padWidth(W); const half = p.w / 2, far = D.pad.speed * DT;
    if(Number.isFinite(input.x)) p.x += clamp(input.x - p.x, -far, far); else if(input.dir) p.x += clamp(input.dir, -1, 1) * D.pad.keys * DT;
    p.x = clamp(p.x, D.left + half, D.right - half); p.v = (p.x - was) / DT;
    if(W.phase === 'READY'){ const b = W.balls[0]; b.x = p.x; W.comboAt++; W.lastBreak++; W.lastHit++; if(input.launch){ W.phase = 'PLAYING'; aimBall(W, b, launchAngle(W)); note(W, 'launch', { x: b.x, y: b.y }); } return; }
    if(W.phase === 'LOST'){ if(--W.wait <= 0){ if(W.lives > 0) ready(W); else{ W.result = 'dead'; note(W, 'dead', {}); } } return; }
    const main = W.balls.find((b) => b.main);
    if(W.phase === 'PLAYING'){
      if(W.lock > 0) W.lock--; if(W.drive > 0 && --W.drive === 0) note(W, 'driveend', {}); if(W.boost > 0) W.boost--; if(W.calm > 0) W.calm--; if(W.combo && W.tick - W.comboAt > ticks(D.combo)) W.combo = 0;
      if(input.drive && !W.drive && !W.lock){ if(W.energy >= D.energy.cost){ W.energy -= D.energy.cost; W.drive = ticks(D.drive.time + lv(W, 'K03') * 0.8); W.lock = ticks(D.drive.lock); W.stats.drives++; note(W, 'drive', { x: main.x, y: main.y }); }else note(W, 'empty', {}); }
      if(W.boss) bossStep(W);
      if(!W.rescued && W.tick - W.lastBreak > ticks(D.rescue.wait)){ W.rescue = W.rescued = true; note(W, 'rescue', {}); }
      guide(W, main);
    }
    for(const b of [...W.balls]){ const s = speedOf(W, b), v = Math.hypot(b.vx, b.vy) || 1; b.vx *= s / v; b.vy *= s / v; moveBall(W, b); if(!b.main && --b.left <= 0) b.gone = true; }
    runQueue(W);
    if(W.phase === 'PLAYING' && !remain(W)){ W.phase = 'CLEARING'; W.wait = ticks(D.chain.close); W.queue = W.queue.filter((e) => e.how !== 'burn' && e.at - W.tick <= W.wait); W.drive = 0; W.score += W.boss ? D.boss : D.clear; note(W, 'clear', { boss: !!W.boss }); }
    if(W.phase === 'CLEARING'){ W.balls = W.balls.filter((b) => !b.gone); if(--W.wait <= 0){ W.result = 'clear'; W.queue = []; } return; }
    if(main.gone){
      if(W.saves > 0){ W.saves--; main.gone = false; main.y = D.pad.y - 8; W.base = Math.min(W.base, D.ball.start * 1.1); const r = new Random(W.rng), deg = r.range(-20, 20); W.rng = r.a; aimBall(W, main, deg); note(W, 'save', { x: main.x }); }
      else{ W.lives--; W.drops++; W.phase = 'LOST'; W.wait = ticks(D.lost); W.balls = []; W.queue = []; W.drive = W.combo = W.boost = 0; W.help = false; note(W, 'lost', { x: main.x, y: main.y }); return; }
    }
    W.balls = W.balls.filter((b) => !b.gone);
  }
  function guide(W, b){ // 残りわずかのとき、上へ飛ぶ鉄球を獲物へ少し曲げる
    const a = D.assist, m = lv(W, 'M01'), list = W.boss ? [] : W.blocks.filter((k) => k.target && !k.dead); const on = list.length > 0 && list.length <= (m ? 5 : a.left) && W.tick - W.lastBreak > ticks(m ? 3 : a.wait);
    if(on && !W.help) W.helpFrom = W.tick; W.help = on; if(!on || b.vy >= 0 || W.calm > 0) return;
    const now = angleOf(b), max = a.turn * (1 + m * 0.2) * DT; let best = null;
    for(const k of list){ const to = Math.atan2(k.x - b.x, b.y - k.y) / RAD, off = to - now; if(k.y > b.y || Math.abs(off) > 60 || (best && Math.abs(off) >= Math.abs(best))) continue; const t = trace(W, b.x, b.y, to, b.r, 0); if(t.block === k) best = off; }
    if(best !== null) turn(b, clamp(best, -max, max));
  }
  return { D, DT, createRun, createStage, step, finishStage, choose, route, offer, check, validate, kindOf, trace, sweep, isPerfect, remain, live, launchAngle, padWidth, speedOf, angleOf, lv, shut, near, hurt, rootOf, spawn, ticks };
})();
if(typeof module !== 'undefined') module.exports = ShatterCore;
