/* SIGNAL SHIFT の中身。時刻(ms)の順に出来事を処理するので、表示の速さで結果が変わらない。 */
const SignalCore = (() => {
  const Random = typeof NazoRandom !== 'undefined' ? NazoRandom : require('../common/random.js');
  const COLS = 5, ROWS = 3, CELLS = COLS * ROWS;
  const CONFIG = Object.freeze({
    start: 7, hp: 3, moveMs: 120, repeatFirst: 300, repeatNext: 120, safetyMs: 50, attempts: 64,
    surviveScore: 10, dataScore: 20, riskScore: 40, riskFrom: 6, riskRate: 0.3, warnMs: 150, lessonSeed: 2008,
    levels: [
      { until: 5, warning: 1500, active: 200, rest: 300, cells: [2, 4], think: 500 },
      { until: 10, warning: 1200, active: 200, rest: 250, cells: [3, 6], think: 450 },
      { until: 20, warning: 1000, active: 200, rest: 220, cells: [4, 8], think: 350 },
      { until: 30, warning: 850, active: 200, rest: 200, cells: [5, 9], think: 300 },
      { until: 50, warning: 750, active: 180, rest: 180, cells: [6, 10], think: 280 },
      { until: Infinity, warning: 700, active: 180, rest: 180, cells: [6, 11], think: 250 }
    ]
  });
  const C = CONFIG;
  const ALL = [...Array(CELLS).keys()];
  const levelOf = (wave) => C.levels.find((l) => wave <= l.until);
  const colOf = (c) => c % COLS, rowOf = (c) => Math.floor(c / COLS);
  const steps = (a, b) => Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b));
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function neighbor(cell, dir){
    const x = colOf(cell) + DIRS[dir][0], y = rowOf(cell) + DIRS[dir][1];
    return x < 0 || x >= COLS || y < 0 || y >= ROWS ? null : y * COLS + x;
  }

  /* ---------- 危険の形 ---------- */
  const basic = {
    column(r){ const a = r.int(0, COLS - 1), b = r.next() < 0.5 ? a : r.int(0, COLS - 1); return ALL.filter((c) => colOf(c) === a || colOf(c) === b); },
    row(r){ const y = r.int(0, ROWS - 1), n = r.int(2, 4), x = r.int(0, COLS - n); return ALL.filter((c) => rowOf(c) === y && colOf(c) >= x && colOf(c) < x + n); },
    checker(r){ const side = r.int(0, 1); return ALL.filter((c) => (colOf(c) + rowOf(c)) % 2 === side); },
    cross(r){ // 中心から横2マス・縦1マス。盤の外は切り捨て
      const at = r.int(0, CELLS - 1);
      return ALL.filter((c) => (rowOf(c) === rowOf(at) && Math.abs(colOf(c) - colOf(at)) <= 2) || (colOf(c) === colOf(at) && Math.abs(rowOf(c) - rowOf(at)) <= 1));
    }
  };
  function sample(r, wave){
    const kinds = ['column', 'row'];
    if(wave >= 11) kinds.push('checker');
    if(wave >= 21) kinds.push('cross');
    if(wave >= 31) kinds.push('composite', 'composite');
    const kind = r.pick(kinds);
    if(kind !== 'composite') return { kind, mask: basic[kind](r) };
    const a = r.pick(Object.keys(basic)), b = r.pick(Object.keys(basic).filter((k) => k !== a));
    const cells = new Set([...basic[a](r), ...basic[b](r)]);
    return { kind, mask: ALL.filter((c) => cells.has(c)) };
  }

  /* player: { origin: 今いるマスか移動先, at: 論理位置, remain: 移動の残り時間 } */
  function createWave(player, wave, seed, history = [], attempts = C.attempts){
    const level = levelOf(wave), r = new Random(Random.mix(wave <= 3 ? C.lessonSeed : seed, wave));
    const budget = level.warning - player.remain - level.think - C.safetyMs;
    const reach = (from, to) => steps(from, to) * C.moveMs;
    const occupied = (c) => c === player.origin || c === player.at;
    for(let i = 0; i < attempts; i++){
      const { kind, mask } = sample(r, wave), key = mask.join();
      if(mask.length < level.cells[0] || mask.length > level.cells[1]) continue;
      if(history.length >= 2 && history.slice(-2).every((h) => h === key)) continue; // 3連続は出さない
      const safe = ALL.filter((c) => !mask.includes(c));
      if(safe.length < 3) continue;
      if(safe.filter((c) => reach(player.origin, c) <= budget).length < (wave <= 5 ? 2 : 1)) continue;
      const good = (c) => !occupied(c) && reach(player.origin, c) + Math.min(...safe.map((s) => reach(c, s))) <= budget;
      const risky = wave >= C.riskFrom && r.next() < C.riskRate ? mask.filter(good) : [];
      const list = risky.length ? risky : safe.filter(good);
      return { wave, kind, mask, key, data: list.length ? r.pick(list) : null, risk: risky.length > 0, fallback: false };
    }
    const cell = r.pick(ALL.filter((c) => !occupied(c)));
    return { wave, kind: 'fallback', mask: [cell], key: String(cell), data: null, risk: false, fallback: true };
  }

  const multiplier = (combo) => Math.min(3, 1 + Math.floor((combo - 1) / 3) * 0.5);

  /* ---------- 進行 ---------- */
  function createGame(seed){
    const g = {
      seed, t: 0, wave: 0, waves: 0, phase: 'break', phaseStart: 0, phaseEnd: 0, current: null, history: [],
      pos: C.start, move: null, buffer: null, held: [], repeatAt: Infinity,
      hp: C.hp, score: 0, combo: 0, bestCombo: 0, collected: false, damaged: false, over: false, events: []
    };
    startPhase(g);
    return g;
  }
  const emit = (g, type, extra) => g.events.push({ type, t: g.t, ...extra });

  function startPhase(g){
    const level = levelOf(Math.max(1, g.wave));
    g.phaseStart = g.t;
    if(g.phase === 'warning'){ // → 発動。この瞬間だけ判定する
      g.phase = 'active'; g.phaseEnd = g.t + level.active;
      g.damaged = g.current.mask.includes(g.pos);
      emit(g, 'pulse');
      if(g.damaged){
        g.hp--; g.combo = 0; emit(g, 'hit', { cell: g.pos });
        if(g.hp === 0){ g.over = true; g.held = []; g.buffer = null; emit(g, 'over'); }
      }
    }else if(g.phase === 'active'){ // → 休止。得点を確定する
      g.phase = 'break'; g.phaseEnd = g.t + level.rest; g.waves++;
      if(!g.damaged){
        let add = C.surviveScore;
        if(g.collected){
          g.combo++; g.bestCombo = Math.max(g.bestCombo, g.combo);
          add += Math.floor((g.current.risk ? C.riskScore : C.dataScore) * multiplier(g.combo));
        }else g.combo = 0;
        g.score += add; emit(g, 'score', { add });
      }
    }else{ // → 次の予告
      g.wave++; g.phase = 'warning'; g.phaseEnd = g.t + levelOf(g.wave).warning;
      g.current = createWave({ at: g.pos, origin: g.move ? g.move.to : g.pos, remain: g.move ? g.move.end - g.t : 0 }, g.wave, g.seed, g.history);
      g.history = [...g.history, g.current.key].slice(-2);
      g.collected = g.damaged = false; emit(g, 'warning');
    }
  }
  function request(g, dir){
    const to = neighbor(g.move ? g.move.to : g.pos, dir);
    if(to === null) return;
    if(g.move) g.buffer = dir;
    else{ g.move = { from: g.pos, to, start: g.t, end: g.t + C.moveMs }; emit(g, 'move'); }
  }
  function arrive(g){
    g.pos = g.move.to; g.move = null;
    if(g.phase === 'warning' && !g.collected && g.current.data === g.pos){ g.collected = true; emit(g, 'data', { risk: g.current.risk }); }
  }
  // to まで進める。同じ時刻なら 移動完了 → フェーズ → 次の移動 の順
  function advance(g, to){
    while(!g.over){
      const next = Math.min(g.move ? g.move.end : Infinity, g.phaseEnd, g.repeatAt);
      if(next > to) break;
      g.t = next;
      if(g.move && g.move.end <= g.t) arrive(g);
      if(g.phaseEnd <= g.t) startPhase(g);
      if(g.over) break;
      if(g.repeatAt <= g.t){ request(g, g.held[g.held.length - 1]); g.repeatAt = g.t + C.repeatNext; }
      if(!g.move && g.buffer){ const dir = g.buffer; g.buffer = null; request(g, dir); }
    }
    if(!g.over) g.t = Math.max(g.t, to);
    return g;
  }
  function press(g, dir){
    if(g.over || g.held.includes(dir)) return;
    g.held.push(dir); g.repeatAt = g.t + C.repeatFirst; request(g, dir);
  }
  function release(g, dir){
    const last = g.held[g.held.length - 1] === dir;
    g.held = g.held.filter((d) => d !== dir);
    if(!g.held.length) g.repeatAt = Infinity;
    else if(last) g.repeatAt = g.t + C.repeatNext; // まだ押している方向に戻る
  }
  function clearInput(g){ g.held = []; g.buffer = null; g.repeatAt = Infinity; }

  return { CONFIG, COLS, ROWS, CELLS, DIRS, levelOf, colOf, rowOf, neighbor, sample, createWave, createGame, advance, press, release, clearInput, multiplier };
})();
if(typeof module !== 'undefined') module.exports = SignalCore;
