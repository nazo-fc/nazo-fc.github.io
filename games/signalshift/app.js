/* SIGNAL SHIFT の画面側 */
(() => {
  const S = SignalCore, $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug');
  const fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null;
  let game = S.createGame(1), drawn = null, hurt = 0, speed = 1;

  const grid = $('grid');
  const cells = Array.from({ length: S.CELLS }, () => { const d = document.createElement('div'); d.className = 'cell'; grid.append(d); return d; });
  grid.insertAdjacentHTML('beforeend', `
    <div id="data"><svg viewBox="0 0 40 40"><path id="gem" fill="#fff" stroke="#0b1424" stroke-width="2" d=""/><text id="worth" x="20" y="26" text-anchor="middle" font-size="15" font-weight="800" fill="#0b1424"></text></svg></div>
    <div id="robot"><svg viewBox="0 0 40 40"><path d="M20 1v7" stroke="#eafffa" stroke-width="3"/><circle cx="20" cy="2" r="3" fill="#eafffa"/><rect class="body" x="4" y="8" width="32" height="24" rx="6" fill="#58d6bd" stroke="#04141a" stroke-width="2"/><rect x="9" y="14" width="22" height="9" rx="4" fill="#04141a"/><circle cx="15" cy="18.5" r="2.5" fill="#fff"/><circle cx="25" cy="18.5" r="2.5" fill="#fff"/><path d="M7 36h10M23 36h10" stroke="#eafffa" stroke-width="5"/><path class="badge" d="M33 0l7 7-7 7-7-7z" fill="#fff" stroke="#04141a" stroke-width="2"/></svg></div>`);
  const place = (e, x, y) => { e.style.transform = `translate(calc(var(--cell) * ${x}), calc(var(--cell) * ${y}))`; };

  const kit = Kit({
    ranking: 'signalshift', key: 'signalShift', title: ['SIGNAL', 'SHIFT'], lead: '次に光る床を読んで、1マス先へ逃げろ',
    help: [
      '方向ボタンか矢印キー（WASDも可）で、上下左右に1マス動く。',
      '<b>！と斜線の床</b>は、ゲージが尽きた瞬間に放電する。その瞬間に乗っていると耐久が1減り、3回で終わり。',
      'それまでは通り抜けても平気。放電した後の床に入っても平気。',
      '<b>数字の付いたひし形</b>を取って無傷で終えると得点。毎回続けて取ると倍率が上がる。40は危ない床の上にある。'
    ],
    best: (d) => `自己ベスト ${d.bestScore}`,
    defaults: { bestScore: 0, bestWaves: 0, bestCombo: 0, totalRuns: 0, settings: { highContrast: false } },
    flags: [['highContrast', 'ハイコントラスト']],
    sounds: {
      data: (t) => t(700, 1400, 0.12, 'triangle', 0.4), move: (t) => t(240, 200, 0.03, 'square', 0.08), warning: (t) => t(520, 520, 0.05, 'triangle', 0.15),
      pulse: (t) => t(130, 60, 0.12, 'sawtooth', 0.14), hit: (t) => t(200, 60, 0.3, 'sawtooth', 0.4), over: (t) => t(300, 60, 0.5, 'triangle', 0.4, 0.1),
      record: (t) => [660, 880, 1320].forEach((f, i) => t(f, f, 0.15, 'triangle', 0.3, i * 0.1)), count: (t) => t(440, 440, 0.06, 'triangle')
    },
    count: { start: 0, resume: 1 }, endDelay: 350,
    begin(){ game = S.createGame(fixed ?? (Math.random() * 2 ** 31 | 0)); drawn = null; hurt = 0; clearPad(); react(); },
    hide(){ S.clearInput(game); clearPad(); },
    change(){ document.documentElement.classList.toggle('high', kit.data.settings.highContrast); },
    tick(dt){ S.advance(game, game.t + dt * 1000 * speed); react(); },
    draw
  });

  function react(){
    for(const e of game.events.splice(0)){
      kit.sound(e.type);
      if(e.type === 'hit'){ hurt = 0.4; kit.buzz(80); }
      if(e.type === 'over') finish();
    }
  }
  function finish(){
    const d = kit.data, record = game.score > d.bestScore, by = S.CONFIG.hp;
    d.totalRuns++; d.bestScore = Math.max(d.bestScore, game.score);
    d.bestWaves = Math.max(d.bestWaves, game.waves); d.bestCombo = Math.max(d.bestCombo, game.bestCombo);
    cells[game.pos].classList.add('fatal');
    kit.finish({
      ranked: fixed === null, headline: `放電に${by}回当たった`, score: game.score, record, note: record ? '新記録！' : `自己ベスト ${d.bestScore}`,
      stats: [['しのいだ波', game.waves], ['最高連続回収', game.bestCombo], ['生存時間', `${(game.t / 1000).toFixed(1)}秒`]]
    });
  }

  /* ---------- 描画 ---------- */
  const text = (id, v) => { const e = $(id); if(e.textContent !== v) e.textContent = v; };
  function draw(state, dt){
    const g = game, w = g.current, look = `${g.seed}/${g.wave}/${g.phase}`;
    if(look !== drawn){
      drawn = look;
      cells.forEach((c, i) => {
        const on = w.mask.includes(i);
        c.className = `cell${on && g.phase === 'warning' ? ' warn' : on && g.phase === 'active' ? ' hot' : ''}${g.over && i === g.pos ? ' fatal' : ''}`;
      });
      $('play').classList.toggle('active', g.phase === 'active');
      $('gem').setAttribute('d', w.risk ? 'M20 -2L42 20 20 42 -2 20z' : 'M20 3L37 20 20 37 3 20z');
      text('worth', w.risk ? '40' : '20');
      if(w.data !== null) place($('data'), S.colOf(w.data), S.rowOf(w.data));
    }
    $('data').hidden = w.data === null || g.collected || g.phase !== 'warning';
    const m = g.move, p = m ? Math.min(1, (g.t - m.start) / (m.end - m.start)) : 0, to = m ? m.to : g.pos;
    place($('robot'), S.colOf(g.pos) + (S.colOf(to) - S.colOf(g.pos)) * p, S.rowOf(g.pos) + (S.rowOf(to) - S.rowOf(g.pos)) * p);
    hurt = Math.max(0, hurt - dt);
    $('robot').classList.toggle('hurt', hurt > 0); $('robot').classList.toggle('got', g.collected);
    const left = Math.max(0, g.phaseEnd - g.t);
    $('grid').classList.toggle('soon', g.phase === 'warning' && left <= S.CONFIG.warnMs);
    $('fill').style.transform = `scaleX(${g.phase === 'break' ? 0 : left / (g.phaseEnd - g.phaseStart)})`;
    text('phase', g.phase === 'warning' ? `放電まで ${(left / 1000).toFixed(1)}秒` : g.phase === 'active' ? '放電' : '休止');
    text('score', String(g.score)); text('hp', '◆'.repeat(g.hp) + '◇'.repeat(S.CONFIG.hp - g.hp));
    $('hp').setAttribute('aria-label', `耐久 ${g.hp}`);
    text('combo', g.combo ? `連続回収 ${g.combo}　×${S.multiplier(g.combo + 1)}` : `${g.wave}波目`);
    $('combo').classList.toggle('on', g.combo > 0);
  }

  /* ---------- 入力 ---------- */
  const keys = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  const sources = new Map(); // どの指・どのキーが、どの方向を押しているか
  function down(id, dir){
    if(kit.state !== 'play') return;
    sources.set(id, dir); S.press(game, dir); react(); lamps();
  }
  function up(id){
    const dir = sources.get(id); if(!sources.delete(id)) return;
    if(![...sources.values()].includes(dir)) S.release(game, dir);
    lamps();
  }
  const lamps = () => document.querySelectorAll('[data-dir]').forEach((b) => b.classList.toggle('down', [...sources.values()].includes(b.dataset.dir)));
  function clearPad(){ sources.clear(); lamps(); }
  document.addEventListener('keydown', (e) => { if(keys[e.code] && kit.state === 'play'){ e.preventDefault(); if(!e.repeat) down(e.code, keys[e.code]); } });
  document.addEventListener('keyup', (e) => up(e.code));
  document.querySelector('.pad').addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-dir]'); if(!b || e.button !== 0) return;
    e.preventDefault(); kit.unlock(); down(e.pointerId, b.dataset.dir);
  });
  for(const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => up(e.pointerId));
  $('pause').addEventListener('click', kit.pause);

  if(DEBUG) window.GAME = { kit, get sim(){ return game; }, set speed(v){ speed = v; }, kill(){ game.hp = 1; game.current.mask = [...cells.keys()]; } };
  kit.run();
})();
