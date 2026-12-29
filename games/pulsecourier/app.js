/* PULSE COURIER の画面側（保存・音・描画・入力・画面遷移） */
(() => {
  const P = PulseCore, C = P.CONFIG;
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const DEBUG = query.has('debug');
  const seed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : C.seed;
  const course = seed === C.seed ? PULSE_COURSE : P.generate(seed);
  const ranked = seed === C.seed; // 開発用シードの記録は残さない

  /* ---------- SaveStore ---------- */
  const KEY = 'pulseCourier';
  const store = (() => {
    const whole = (v) => Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let works = true, raw = {};
    try{ raw = JSON.parse(localStorage.getItem(KEY)) || {}; }
    catch(err){ if(!(err instanceof SyntaxError)) works = false; }
    if(typeof raw !== 'object' || raw.schemaVersion !== 1) raw = {};
    const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const flag = (v, fallback) => typeof v === 'boolean' ? v : fallback;
    const data = {
      schemaVersion: 1,
      bestScore: whole(raw.bestScore),
      bestRun: raw.bestRun && typeof raw.bestRun === 'object' ? raw.bestRun : null,
      attempts: whole(raw.attempts), completedRuns: whole(raw.completedRuns),
      settings: {
        sfx: flag(s.sfx, true), bgm: flag(s.bgm, false), reduced: flag(s.reduced, calm), guideSeen: flag(s.guideSeen, false),
        volume: Number.isFinite(s.volume) ? Math.max(0, Math.min(100, s.volume)) : 60
      }
    };
    const save = () => {
      try{ localStorage.setItem(KEY, JSON.stringify(data)); }catch{ works = false; }
      $('notice').textContent = works ? '' : 'このブラウザでは記録を保存できません（プレイはできます）';
    };
    return { data, save };
  })();
  const settings = store.data.settings;

  /* ---------- AudioController ---------- */
  const audio = (() => {
    let ctx, master, voices = 0, nextNote = 0, beat = 0;
    const unlock = () => {
      if(!ctx){
        const Context = window.AudioContext || window.webkitAudioContext;
        if(!Context) return;
        ctx = new Context();
        const limiter = ctx.createDynamicsCompressor();
        master = ctx.createGain();
        master.connect(limiter).connect(ctx.destination);
      }
      ctx.resume();
      master.gain.value = settings.volume / 100 * 0.5;
    };
    function tone(from, to, length, { type = 'square', level = 0.25, delay = 0 } = {}){
      if(!ctx || voices >= 8) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + length);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(master);
      voices++; o.onended = () => { voices--; };
      o.start(t); o.stop(t + length + 0.02);
    }
    const list = {
      flip: (e) => tone(e.g < 0 ? 340 : 520, e.g < 0 ? 520 : 340, 0.07, { level: 0.14 }),
      beacon: (e) => { tone(880, 1320, 0.12, { type: 'triangle', level: 0.4 }); if(e.combo === 3 || e.combo === 5) tone(1320, 1980, 0.18, { type: 'triangle', delay: 0.09 }); },
      hit: () => tone(180, 70, 0.28, { type: 'sawtooth', level: 0.35 }),
      fail: () => tone(240, 55, 0.4, { type: 'triangle', level: 0.4 }),
      complete: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.2, { type: 'triangle', delay: i * 0.1 })),
      record: () => [784, 988, 1175].forEach((f, i) => tone(f, f, 0.16, { delay: 0.45 + i * 0.09, level: 0.16 })),
      count: () => tone(440, 440, 0.07, { type: 'triangle' })
    };
    const play = (name, event = {}) => { if(settings.sfx && list[name]) list[name](event); };
    // BGM: 短い自作フレーズの繰り返し
    const line = [110, 0, 165, 110, 0, 220, 165, 0, 98, 0, 147, 98, 0, 196, 147, 0];
    function music(on){
      if(!ctx || !settings.bgm || !on){ nextNote = 0; return; }
      if(!nextNote) nextNote = ctx.currentTime + 0.05;
      while(nextNote < ctx.currentTime + 0.12){
        const f = line[beat++ % line.length];
        if(f) tone(f, f, 0.16, { type: 'triangle', level: 0.12, delay: Math.max(0, nextNote - ctx.currentTime) });
        nextNote += 0.15;
      }
    }
    return { unlock, play, music };
  })();

  /* ---------- 状態 ---------- */
  let state = 'TITLE'; // TITLE GUIDE COUNTDOWN PLAYING PAUSED ENDING RESULT。設定はその上に重ねる
  let sim = P.createSim(course);
  let owed = 0, flips = 0, blend = 1, speed = 1, scripted = null;
  let countLeft = 0, countBeat = 1, shown = '', endLeft = 0, guideThenStart = false;
  let lastInput = { at: -1000, kind: '' };
  let drift = 0, trail = [], sparks = [], popups = [], ring = 0, hurt = 0;

  /* ---------- UI ---------- */
  const screens = { TITLE: 'title', GUIDE: 'guide', RANKING: 'ranking', COUNTDOWN: 'count', PAUSED: 'paused', RESULT: 'result' };
  const mainButton = { TITLE: 'start', GUIDE: 'guideOk', RANKING: 'closeRanking', PAUSED: 'resume', RESULT: 'retry' };
  function go(next){
    state = next;
    for(const [name, id] of Object.entries(screens)) $(id).hidden = name !== next;
    $('settings').hidden = true;
    $('pauseButton').disabled = !['PLAYING', 'COUNTDOWN'].includes(next);
    if(document.activeElement) document.activeElement.blur();
    if(mainButton[next] && next !== 'RESULT') $(mainButton[next]).focus({ preventScroll: true });
    for(const id of ['hud', 'foot']) $(id).style.visibility = next === 'TITLE' ? 'hidden' : '';
    if(next === 'TITLE') $('titleBest').textContent = store.data.bestScore;
  }
  $('heroHere').innerHTML = Retro.image('demae', 4); $('picRamen').setAttribute('href', Retro.url('ramen')); $('picKusuri').setAttribute('href', Retro.url('kusuri'));
  const setText = (id, text) => { const e = $(id); if(e.textContent !== text) e.textContent = text; };
  const clock = (t) => `00:${String(Math.min(59, Math.floor(t))).padStart(2, '0')}`;
  function hud(){
    const t = P.timeOf(sim), m = P.multiplier(sim.combo);
    setText('score', `${P.scoreOf(sim)}点`);
    setText('time', `${t >= C.duration ? '01:00' : clock(t)} / 01:00`);
    setText('shield', '♥'.repeat(sim.shield) + '♡'.repeat(C.shields - sim.shield));
    $('shield').setAttribute('aria-label', `シールド ${sim.shield}`);
    setText('combo', `連続 ×${m}`);
    $('combo').classList.toggle('hot', m > 1);
    $('fill').style.width = `${t / C.duration * 100}%`;
  }

  const tell = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail })); // 歴代トップ10（../ranking.js）へ
  function begin(beat){
    tell('gamestart');
    sim = P.createSim(course);
    owed = 0; flips = 0; blend = 1;
    trail = []; sparks = []; popups = []; ring = 0; hurt = 0;
    if(ranked){ store.data.attempts++; store.save(); }
    hud();
    countdown(beat);
  }
  function countdown(beat){ countBeat = beat; countLeft = 3 * beat; shown = ''; go('COUNTDOWN'); }
  function pause(){ if(state === 'PLAYING' || state === 'COUNTDOWN'){ flips = 0; go('PAUSED'); } }

  function finish(){
    const score = P.scoreOf(sim), done = sim.status === 'complete';
    const record = ranked && !scripted && score > store.data.bestScore;
    if(ranked && !scripted){
      if(done) store.data.completedRuns++;
      if(record){
        store.data.bestScore = score;
        store.data.bestRun = { time: P.timeOf(sim), collected: sim.collected, maxCombo: sim.maxCombo, completed: done, seed, version: C.version };
      }
      store.save();
    }
    if(record) audio.play('record');
    $('outcome').textContent = done ? '配送完了' : `配送失敗：${sim.cause === 'boundary' ? '壁に激突' : '柵に激突'}`;
    $('big').textContent = score;
    $('record').textContent = record ? '新記録！' : `自己ベスト ${store.data.bestScore}`;
    const rate = sim.arrived ? ` (${Math.round(sim.collected / sim.arrived * 100)}%)` : '';
    $('stats').replaceChildren(...[
      ['生存時間', `${P.timeOf(sim).toFixed(1)}秒`], ['ラーメン', `${sim.collected}/${sim.arrived}${rate}`],
      ['最大コンボ', String(sim.maxCombo)], ['残シールド', String(sim.shield)]
    ].flatMap(([k, v]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v; return [dt, dd];
    }));
    go('RESULT');
    $('resultRanking').hidden = !ranked || !!scripted;
    if(ranked && !scripted) tell('gameover', { score });
    // 連打の勢いでリトライを押してしまわないよう、少しだけ待つ
    const buttons = [$('retry'), $('toTitle')];
    buttons.forEach((b) => { b.disabled = true; });
    setTimeout(() => {
      buttons.forEach((b) => { b.disabled = false; });
      if(state === 'RESULT') $('retry').focus({ preventScroll: true });
    }, 400);
  }

  function showSettings(on){
    $('settings').hidden = !on;
    $('setSfx').checked = settings.sfx; $('setBgm').checked = settings.bgm;
    $('setVolume').value = settings.volume; $('setReduced').checked = settings.reduced;
    $(on ? 'closeSettings' : mainButton[state]).focus({ preventScroll: true });
  }
  function muteLabel(){
    $('mute').textContent = settings.sfx || settings.bgm ? '♪' : '×';
    $('mute').setAttribute('aria-label', settings.sfx || settings.bgm ? '音を消す' : '音を出す');
  }
  function toggleMute(){
    const on = settings.sfx || settings.bgm;
    if(on) toggleMute.before = { sfx: settings.sfx, bgm: settings.bgm };
    Object.assign(settings, on ? { sfx: false, bgm: false } : toggleMute.before || { sfx: true });
    store.save(); muteLabel();
  }

  const click = (id, action) => $(id).addEventListener('click', () => { audio.unlock(); action(); });
  click('start', () => {
    if(settings.guideSeen) begin(1);
    else{ guideThenStart = true; go('GUIDE'); }
  });
  click('openGuide', () => { guideThenStart = false; go('GUIDE'); });
  click('openRanking', () => { go('RANKING'); tell('rankingopen'); });
  click('closeRanking', () => go('TITLE'));
  click('guideOk', () => {
    settings.guideSeen = true; store.save();
    if(guideThenStart) begin(1); else go('TITLE');
  });
  click('resume', () => countdown(0.6));
  click('quit', () => go('TITLE'));
  click('retry', () => begin(0.6));
  click('toTitle', () => go('TITLE'));
  click('openSettings', () => showSettings(true));
  click('pauseSettings', () => showSettings(true));
  click('closeSettings', () => showSettings(false));
  click('pauseButton', pause);
  click('mute', () => { toggleMute(); $('mute').blur(); });
  click('resetBest', () => {
    if(!confirm('自己ベストを消しますか？元には戻せません。')) return;
    store.data.bestScore = 0; store.data.bestRun = null; store.save();
    $('titleBest').textContent = 0;
  });
  for(const [id, key] of [['setSfx', 'sfx'], ['setBgm', 'bgm'], ['setReduced', 'reduced']]){
    $(id).addEventListener('change', (e) => { settings[key] = e.target.checked; store.save(); muteLabel(); });
  }
  $('setVolume').addEventListener('change', (e) => { settings.volume = Number(e.target.value); store.save(); audio.unlock(); audio.play('beacon'); });

  /* ---------- InputController ---------- */
  function requestFlip(kind){
    if(state !== 'PLAYING' || scripted) return;
    const at = performance.now();
    // 1回の操作が別の種類のイベントとして重ねて届いたときだけ捨てる
    if(kind !== lastInput.kind && at - lastInput.at < 50) return;
    lastInput = { at, kind };
    flips++;
  }
  $('app').addEventListener('pointerdown', (e) => {
    if(e.target.closest('button,a,.overlay') || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    requestFlip(e.pointerType);
  });
  $('app').addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => {
    if(e.target.closest('input') && e.code !== 'Escape') return; // 名前の入力と設定を邪魔しない
    const inSettings = !$('settings').hidden;
    if(e.code === 'Space'){
      if(['PLAYING', 'COUNTDOWN', 'ENDING'].includes(state) || e.repeat) e.preventDefault();
      if(!e.repeat) requestFlip('key');
    }else if(e.code === 'Enter'){
      if(e.repeat) e.preventDefault();
      else if(!e.target.closest('button,a,input') && mainButton[state] && !inSettings) $(mainButton[state]).click();
    }else if(e.code === 'Escape' && !e.repeat){
      if(inSettings) showSettings(false);
      else if(state === 'PAUSED') $('resume').click();
      else if(state === 'RANKING') go('TITLE');
      else pause();
    }else if(e.code === 'KeyM' && !e.repeat) toggleMute();
  });
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if(document.hidden) pause(); });

  /* ---------- Renderer ---------- */
  const view = $('view'), g = view.getContext('2d');
  function layout(){
    const app = $('app'), css = getComputedStyle(app);
    const w = app.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const h = app.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    // 横長で低い画面では、帯を上下の「プレイに使わない45px」に重ねて画面を広く使う
    const height = Math.min(w * 9 / 16, (h - 78) / 0.85), width = height * 16 / 9;
    const lap = Math.max(0, Math.min(height * 0.075, (height + 78 - h) / 2));
    view.style.width = `${width}px`; view.style.height = `${height}px`;
    for(const id of ['hud', 'foot']) $(id).style.width = `${width}px`;
    $('hud').style.marginBottom = `${-lap}px`; $('foot').style.marginTop = `${-lap}px`;
    view.width = C.width / 1.6; view.height = Math.round(C.height / 1.6); // 粗い画素で描いて引き伸ばす
  }
  addEventListener('resize', layout);

  const city = [[0.08, '#3a2468', 230, 80], [0.2, '#52307c', 160, 66], [0.42, '#2a1850', 105, 96]].map(([rate, color, tall, wide]) => {
    const blocks = [];
    let x = 0;
    while(x < 1400){
      const w = wide * (0.6 + Math.random()), h = tall * (0.5 + Math.random() * 1.1);
      const lamps = [];
      for(let i = 0; i < 4; i++) lamps.push([6 + Math.random() * (w - 14), 10 + Math.random() * (h - 14)]);
      blocks.push({ x, w, h, lamps, neon: rate > 0.3 && ['#ff4a8a', '#5ff0ff', '#ffe14a', '#6fff6a'][blocks.length % 4] }); x += w + Math.random() * 18;
    }
    return { rate, color, blocks, span: x };
  });
  function drawCity(offset){
    ['#1a1048', '#2a1458', '#441a68', '#66206a', '#8a2a64'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 108, C.width, 108); });
    g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(760, 130, 34, 0, 7); g.fill();
    for(const layer of city){
      const shift = offset * layer.rate % layer.span;
      for(const b of layer.blocks) for(const x of [b.x - shift, b.x - shift + layer.span]){
        if(x > C.width || x + b.w < 0) continue;
        g.fillStyle = layer.color; g.fillRect(x, C.bottom - b.h, b.w + 1, b.h);
        g.fillStyle = '#ffcf5a';
        for(const [lx, ly] of b.lamps) g.fillRect(x + lx, C.bottom - b.h + ly, 8, 8);
        if(b.neon){ g.strokeStyle = b.neon; g.lineWidth = 3; g.strokeRect(x + 12, C.bottom - b.h - 20, b.w - 24, 18); g.fillStyle = b.neon; for(let i = 20; i < b.w - 26; i += 14) g.fillRect(x + i, C.bottom - b.h - 14, 8, 6); }
      }
    }
  }
  function drawRails(){
    const shift = (state === 'TITLE' ? drift : P.distance(P.timeOf(sim))) % 48;
    for(const [y, h, edge] of [[0, C.top, C.top - 6], [C.bottom, C.height - C.bottom, C.bottom]]){ // 商店街のアーケードと歩道
      g.fillStyle = '#5a2a1c'; g.fillRect(0, y, C.width, h); g.fillStyle = '#c84a2a'; for(let x = -shift; x < C.width; x += 48) g.fillRect(x, y, 24, h); g.fillStyle = '#fff'; g.fillRect(0, edge, C.width, 6);
    }
  }
  function arrow(x, y, size, direction){
    g.beginPath(); g.moveTo(x - size, y); g.lineTo(x + size, y); g.lineTo(x, y + size * 1.2 * direction); g.fill();
  }
  function drawObstacle(o, x, y){
    g.fillStyle = '#ffd52e'; g.fillRect(x, y, o.w, o.h);
    g.save(); g.beginPath(); g.rect(x, y, o.w, o.h); g.clip();
    g.strokeStyle = '#2a2026'; g.lineWidth = 10;
    for(let i = -o.h; i < o.w; i += 28){ g.beginPath(); g.moveTo(x + i, y + o.h); g.lineTo(x + i + o.h, y); g.stroke(); }
    g.restore();
    g.strokeStyle = '#1b1020'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, o.w - 6, o.h - 6); g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, o.w - 2, o.h - 2);
    if(o.kind === 'moving' || o.kind === 'branch'){
      const cx = x + o.w / 2, cy = y + o.h / 2, size = o.kind === 'moving' ? 9 : 11;
      g.fillStyle = '#e02a3a'; g.fillRect(cx - 14, cy - 24, 28, 48); g.fillStyle = '#fff'; arrow(cx, cy - 6, size, -1); arrow(cx, cy + 6, size, 1);
    }
  }
  function drawBeacon(b, x){
    g.globalAlpha = 0.35; g.fillStyle = b.repair ? '#fff' : '#ffe14a'; g.beginPath(); g.arc(x, b.y, 24, 0, 7); g.fill(); g.globalAlpha = 1;
    Retro.put(g, b.repair ? 'kusuri' : 'ramen', x, b.y, 1.6);
  }
  function drawDrone(x, y, sign){
    const safe = sim.n < sim.safeUntil && state !== 'TITLE';
    if(safe && !settings.reduced) g.globalAlpha = Math.floor(sim.n / 15) % 2 ? 0.45 : 1;
    if(safe){ g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 27, 0, 7); g.stroke(); }
    Retro.put(g, 'demae', x, y, 1.6, 0, sign); // 重力の向きに合わせて逆さになる
    g.fillStyle = '#5fe3ff'; arrow(x, y + 26 * sign, 7, sign);
    g.globalAlpha = 1;
  }

  function draw(){
    const scale = view.width / C.width;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    const title = state === 'TITLE' || (state === 'GUIDE');
    const t = title ? 0 : Math.max(0, sim.n - 1 + blend) * P.DT;
    const d = P.distance(t), y = title ? 270 + Math.sin(drift / 26) * 14 : sim.prevY + (sim.y - sim.prevY) * blend;
    if(hurt > 0 && !settings.reduced) g.translate(Math.sin(hurt * 90) * hurt * 16, Math.cos(hurt * 70) * hurt * 10);
    drawCity(title ? drift : d);
    if(!title){
      g.strokeStyle = '#5fe3ff'; g.lineWidth = 3; g.globalAlpha = 0.35;
      g.beginPath(); trail.forEach(([wx, wy], i) => g[i ? 'lineTo' : 'moveTo'](wx - d, wy)); g.lineTo(C.droneX - 10, y); g.stroke(); g.globalAlpha = 1;
      for(const o of sim.obstacles){ const x = o.x - d; if(x < C.width + 5 && x + o.w > -5) drawObstacle(o, x, P.obstacleY(o, t)); }
      for(const b of sim.beacons){ const x = b.x - d; if(b.state !== 'got' && x < C.width + 25 && x > -25) drawBeacon(b, x); }
    }
    drawRails();
    for(const s of sparks){ g.globalAlpha = Math.max(0, s.life * 2.2); g.fillStyle = s.color; g.fillRect(s.x - 2.5, s.y - 2.5, 5, 5); }
    g.globalAlpha = 1;
    if(ring > 0){ g.strokeStyle = '#5fe3ff'; g.lineWidth = 3; g.globalAlpha = ring * 4; g.beginPath(); g.arc(C.droneX, y, 14 + (0.25 - ring) * 90, 0, 7); g.stroke(); g.globalAlpha = 1; }
    if(!title) drawDrone(C.droneX, y, sim.g);
        for(const p of popups){ g.globalAlpha = Math.min(1, p.life * 3); Retro.text(g, p.text, 90, p.y - (0.7 - p.life) * 40, 32, '#ffe14a', 'center'); }
    g.globalAlpha = 1;
    if(hurt > 0){ g.strokeStyle = '#fff'; g.lineWidth = 10; g.globalAlpha = hurt * 1.5; g.strokeRect(5, C.top + 5, C.width - 10, C.bottom - C.top - 10); g.globalAlpha = 1; }
    if(state === 'ENDING'){
      const p = 1 - endLeft / (sim.status === 'complete' ? 0.7 : 0.35);
      g.strokeStyle = sim.status === 'complete' ? '#5fe3ff' : '#fff'; g.lineWidth = 6; g.globalAlpha = Math.max(0, 1 - p);
      g.beginPath(); g.arc(C.droneX, y, 20 + p * (sim.status === 'complete' ? 800 : 90), 0, 7); g.stroke(); g.globalAlpha = 1;
    }
    if(DEBUG){
      g.strokeStyle = '#f0f'; g.lineWidth = 1; g.beginPath(); g.arc(C.droneX, y, C.radius, 0, 7); if(!title) g.stroke();
      g.textAlign = 'left'; g.font = '16px monospace'; g.fillStyle = '#fff';
      g.fillText(`seed ${seed} n ${sim.n} vy ${sim.vy.toFixed(0)} g ${sim.g}`, 10, 530);
    }
  }

  /* ---------- 進行 ---------- */
  function react(e){
    audio.play(e.type, { ...e, g: sim.g });
    if(e.type === 'flip') ring = 0.25;
    if(e.type === 'hit') hurt = 0.4;
    if(e.type === 'beacon'){
      popups.push({ text: `+${e.gain}`, y: Math.max(110, sim.y - 34), life: 0.7 });
      for(let i = 0; i < 10; i++){
        const a = i / 10 * 6.283;
        sparks.push({ x: C.droneX, y: e.y, vx: Math.cos(a) * 170 - 120, vy: Math.sin(a) * 170, life: 0.45, color: e.repair ? '#fff' : '#ffc247' });
      }
    }
  }
  function effects(dt){
    ring = Math.max(0, ring - dt); hurt = Math.max(0, hurt - dt);
    for(const s of sparks){ s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    for(const p of popups) p.life -= dt;
    sparks = sparks.filter((s) => s.life > 0); popups = popups.filter((p) => p.life > 0);
  }

  let last = 0;
  function frame(now){
    const gap = (now - last) / 1000, dt = Math.max(0, Math.min(gap, 0.1));
    last = now;
    if(state === 'TITLE' || state === 'GUIDE') drift += dt * 30;
    else if(state === 'COUNTDOWN'){
      countLeft -= dt;
      const n = String(Math.max(1, Math.ceil(countLeft / countBeat)));
      if(n !== shown){ shown = n; $('count').textContent = n; audio.play('count'); }
      if(countLeft <= 0){ flips = 0; go('PLAYING'); }
    }else if(state === 'PLAYING' && gap > 1) pause(); // 長く固まったら勝手に進めない
    else if(state === 'PLAYING'){
      owed += dt * speed;
      while(owed >= P.DT && sim.status === 'playing'){
        owed -= P.DT;
        if(scripted) while(scripted[0] === sim.n){ scripted.shift(); flips++; }
        P.step(sim, flips); flips = 0;
        sim.events.forEach(react);
        if(sim.n % 4 === 0){ trail.push([P.distance(P.timeOf(sim)) + C.droneX - 10, sim.y]); if(trail.length > 12) trail.shift(); }
      }
      blend = sim.status === 'playing' ? owed / P.DT : 1;
      effects(dt); hud();
      if(sim.status !== 'playing'){ endLeft = sim.status === 'complete' ? 0.7 : 0.35; state = 'ENDING'; $('pauseButton').disabled = true; }
    }else if(state === 'ENDING'){
      effects(dt); endLeft -= dt;
      if(endLeft <= 0) finish();
    }
    audio.music(state === 'PLAYING');
    draw();
    requestAnimationFrame(frame);
  }

  if(DEBUG) window.PULSE = {
    get state(){ return state; }, get sim(){ return sim; }, course, store,
    set speed(v){ speed = v; },
    script(log){ scripted = log && [...log]; } // 入力ログの再生（記録には残さない）
  };
  layout(); muteLabel(); hud(); go('TITLE'); store.save();
  requestAnimationFrame((now) => { last = now; frame(now); });
})();
