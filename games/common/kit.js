/* ゲーム共通の枠: 画面遷移、保存、音、設定、ポーズ。遊びの中身は各ゲームが渡す。

   const kit = Kit({
     key, title:[前, 後], billing:あおり文句, hero:[Retro の絵の名前, 倍率], lead, help:[…], best:(data) => 文字, defaults:{…},
     flags:[[設定名, 表示名]], sounds:{ 名前:(tone, 値) => … }, count:{ start, resume }, endDelay,
     begin(option), tick(dt), draw(state), hide(), quick: 確認なしで最初から, quitText, ranking: 歴代トップ10でのゲーム名（../ranking.js を app.js の後に読む）
   }) */
function Kit(o){
  const $ = (q) => document.querySelector(q);
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

  /* ---------- 保存 ---------- */
  const defaults = { schemaVersion: 1, ...o.defaults, settings: { volume: 0.6, vibration: true, ...(o.defaults && o.defaults.settings) } };
  let works = true;
  // 初期値と同じ形のものだけを受け取る。おかしな値は項目ごとに初期値へ戻す
  function clean(value, base){
    if(base === null) return value && typeof value === 'object' ? value : null;
    if(typeof base === 'number') return Number.isFinite(value) && value >= 0 ? value : base;
    if(typeof base !== 'object') return typeof value === typeof base ? value : base;
    if(Array.isArray(base)) return Array.isArray(value) ? value : base;
    const from = value && typeof value === 'object' ? value : {};
    return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, clean(from[k], v)]));
  }
  const data = (() => {
    let text = null, raw = null;
    try{ text = localStorage.getItem(o.key); }catch{ works = false; }
    try{ raw = JSON.parse(text); }catch{ /* 下で退避する */ }
    if(!raw || typeof raw !== 'object' || raw.schemaVersion !== 1){
      if(text) try{ localStorage.setItem(`${o.key}.broken`, text); }catch{ works = false; }
      raw = {};
    }
    const d = clean(raw, defaults);
    d.settings.volume = Math.min(1, d.settings.volume);
    return d;
  })();
  function save(){
    try{ localStorage.setItem(o.key, JSON.stringify(data)); works = true; }catch{ works = false; }
    document.querySelectorAll('.notice').forEach((e) => { e.textContent = works ? '' : '記録を保存できませんでした（プレイは続けられます）'; });
  }

  /* ---------- 音と振動 ---------- */
  const { unlock, sound } = KitAudio(() => data.settings.volume, o.sounds);
  const buzz = (ms) => { if(data.settings.vibration && navigator.vibrate) navigator.vibrate(ms); };

  /* ---------- 画面 ---------- */
  const app = $('#app');
  const notice = '<p class="dim notice" role="status"></p>';
  const screens = {
    title: el(`<section class="overlay"><div class="panel"><div class="keitai" aria-hidden="true"><span>▂▄▆ 圏内</span><span class="clock"></span></div>${Retro.image(...o.hero)}<h1>${o.title[0]} <span>${o.title[1]}</span></h1><p class="billing">${o.billing}</p><p>${o.lead}</p><p class="best"></p>
      <div class="buttons"><button type="button" class="main" data-do="start">スタート</button></div>
      <div class="buttons extra"><button type="button" data-do="help">遊び方</button><button type="button" data-do="ranking">ランキング</button><button type="button" data-do="settings">設定</button><a class="link" href="../../game.html">ゲーセンへ</a></div>${notice}</div></section>`),
    help: el(`<section class="overlay"><div class="panel"><h2>遊び方</h2><ul class="help">${o.help.map((h) => `<li>${h}</li>`).join('')}</ul><div class="buttons"><button type="button" class="main" data-do="back">戻る</button></div></div></section>`),
    ranking: el(`<section class="overlay"><div class="panel"><h2>歴代トップ10</h2><div data-ranking="${o.ranking}" data-lazy>読み込み中…</div><div class="buttons"><button type="button" class="main" data-do="back">戻る</button></div></div></section>`),
    count: el('<section class="overlay count" aria-live="assertive"></section>'),
    paused: el(`<section class="overlay"><div class="panel"><h2>ポーズ中</h2><div class="buttons"><button type="button" class="main" data-do="resume">再開</button></div>
      <div class="buttons"><button type="button" data-do="restart">最初から</button><button type="button" data-do="settings">設定</button><button type="button" data-do="quit">タイトルへ</button></div></div></section>`),
    result: el(`<section class="overlay"><div class="panel high"><h2 class="headline"></h2><div class="big"></div><p class="record"></p><dl class="stats"></dl>
      <div class="buttons"><button type="button" class="main" data-do="retry">もう一回</button><button type="button" data-do="title">タイトルへ</button></div>${notice}<div data-entry></div><div data-ranking="${o.ranking}" data-lazy hidden></div></div></section>`)
  };
  const flags = [['vibration', '振動'], ...(o.flags || [])];
  const settings = el(`<section class="overlay" hidden><div class="panel"><h2>設定</h2>
    <label class="set">音量<input type="range" min="0" max="1" step="0.1" data-set="volume" /></label>
    ${flags.map(([k, label]) => `<label class="set">${label}<input type="checkbox" data-set="${k}" /></label>`).join('')}
    <div class="buttons"><button type="button" data-do="reset">記録を消す</button><button type="button" class="main" data-do="closeSettings">閉じる</button></div></div></section>`);
  const ask = el('<section class="overlay" hidden><div class="panel" role="alertdialog"><p></p><div class="buttons"><button type="button" class="main" data-do="no">やめる</button><button type="button" data-do="yes"></button></div></div></section>');
  Object.values(screens).forEach((s) => { s.hidden = true; app.append(s); });
  app.append(settings, ask);

  const kit = { state: 'title', data, save, sound, buzz, unlock };
  let option, onYes, countLeft = 0, countNow = '', counting = 'start', endLeft = 0, result = null;
  const focus = (s) => { const b = s && s.querySelector('.main'); if(b) b.focus({ preventScroll: true }); };
  const top = () => [ask, settings].find((s) => !s.hidden) || screens[kit.state];
  function go(state){
    kit.state = state;
    for(const [name, s] of Object.entries(screens)) s.hidden = name !== state;
    settings.hidden = ask.hidden = true;
    if(document.activeElement) document.activeElement.blur();
    screens.title.querySelector('.clock').textContent = new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
    if(state === 'title') screens.title.querySelector('.best').textContent = o.best(data);
    focus(screens[state]);
    if(o.change) o.change(state);
  }
  const tell = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail }));
  function begin(value){ option = value; tell('gamestart'); o.begin(value); count('start'); }
  function count(kind){
    counting = kind; countLeft = (o.count && o.count[kind]) || 0; countNow = '';
    go(countLeft ? 'count' : 'play');
  }
  function pause(){
    if(kit.state !== 'play' && kit.state !== 'count') return;
    if(o.hide) o.hide();
    go('paused');
  }
  function confirm(text, yes, action){
    ask.querySelector('p').textContent = text; ask.querySelector('[data-do=yes]').textContent = yes;
    onYes = action; ask.hidden = false; focus(ask);
  }
  // 1プレイの終わり。少し余韻を見せてから結果を出す。ranked が false なら歴代トップ10に載せない
  kit.finish = (r) => { result = r; endLeft = (o.endDelay || 500) / 1000; kit.state = 'ending'; save(); };
  function showResult(){
    const s = screens.result, set = (q, t) => { s.querySelector(q).textContent = t; };
    go('result');
    set('.headline', result.headline); set('.big', result.score); set('.record', result.note);
    s.querySelector('dl').replaceChildren(...result.stats.flatMap(([k, v]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v; return [dt, dd];
    }));
    s.querySelector('[data-ranking]').hidden = result.ranked === false;
    if(result.ranked !== false) tell('gameover', { score: result.score });
    if(result.record) sound('record');
    // 連打や押しっぱなしの勢いで再開しないよう、少しだけ待つ
    const buttons = [...s.querySelectorAll('button')];
    buttons.forEach((b) => { b.disabled = true; });
    setTimeout(() => { buttons.forEach((b) => { b.disabled = false; }); if(kit.state === 'result') focus(s); }, 300);
  }
  kit.pause = pause; kit.begin = begin; kit.confirm = confirm; kit.go = go;

  const actions = {
    start: () => begin(), retry: () => begin(option), help: () => go('help'), ranking: () => { go('ranking'); tell('rankingopen'); }, back: () => go('title'), title: () => go('title'),
    resume: () => count(counting === 'start' && countLeft > 0 ? 'start' : 'resume'),
    restart: () => o.quick ? begin(option) : confirm('今のプレイをやめて、最初からやり直しますか？', '最初から', () => begin(option)),
    quit: () => confirm(o.quitText || '今のプレイをやめて、タイトルに戻りますか？記録は残りません。', 'タイトルへ', () => go('title')),
    settings: () => {
      settings.querySelectorAll('[data-set]').forEach((i) => { const v = data.settings[i.dataset.set]; if(i.type === 'range') i.value = v; else i.checked = v; });
      settings.hidden = false; focus(settings);
    },
    closeSettings: () => { settings.hidden = true; focus(top()); },
    reset: () => confirm('記録を消しますか？元には戻せません。', '消す', () => {
      for(const k of Object.keys(defaults)) if(k !== 'settings') data[k] = structuredClone(defaults[k]);
      save(); ask.hidden = true;
      screens.title.querySelector('.best').textContent = o.best(data); focus(settings);
    }),
    no: () => { ask.hidden = true; focus(top()); },
    yes: () => onYes()
  };
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]');
    if(!b || !actions[b.dataset.do]) return;
    unlock(); actions[b.dataset.do]();
  });
  settings.addEventListener('change', (e) => {
    const k = e.target.dataset.set;
    data.settings[k] = e.target.type === 'range' ? Number(e.target.value) : e.target.checked;
    save(); unlock();
    if(k === 'volume' && o.sounds) sound(Object.keys(o.sounds)[0]);
    if(o.change) o.change(kit.state);
  });
  document.addEventListener('keydown', (e) => {
    if(e.target.closest('input') && e.code !== 'Escape') return; // 名前の入力と設定を邪魔しない
    const covered = !ask.hidden || !settings.hidden;
    if(e.repeat){ if(['Space', 'Enter'].includes(e.code)) e.preventDefault(); return; }
    if(e.code === 'Escape'){
      if(!ask.hidden) actions.no();
      else if(!settings.hidden) actions.closeSettings();
      else if(kit.state === 'paused') actions.resume();
      else if(['help', 'ranking'].includes(kit.state)) actions.back();
      else pause();
    }else if(e.code === 'Enter' && !e.target.closest('button,a,input') && !covered){
      const b = screens[kit.state] && screens[kit.state].querySelector('.main'); if(b) b.click();
    }
  });
  app.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if(document.hidden) pause(); });

  /* ---------- 進行 ---------- */
  let before = 0;
  function frame(now){
    const dt = Math.max(0, (now - before) / 1000); before = now;
    if(kit.state === 'count'){
      countLeft -= Math.min(dt, 0.1);
      const n = String(Math.max(1, Math.ceil(countLeft)));
      if(n !== countNow){ countNow = n; screens.count.textContent = n; sound('count'); }
      if(countLeft <= 0) go('play');
    }else if(kit.state === 'play'){ if(dt > (o.maxGap || 1)) pause(); else o.tick(dt); } // 長く固まったら勝手に進めない
    else if(kit.state === 'ending'){ endLeft -= Math.min(dt, 0.1); if(endLeft <= 0) showResult(); }
    o.draw(kit.state, Math.min(dt, 0.1));
    requestAnimationFrame(frame);
  }
  kit.run = () => { save(); go('title'); requestAnimationFrame((now) => { before = now; frame(now); }); };
  return kit;
}

/* 決まった比率の画面を、伸ばさずに窓いっぱいへ収める。--u は論理1pxの大きさ。
   絵(g)は粗い画素で描いて引き伸ばし、文字(t)は上に重ねた細かい画用紙に描く */
function KitStage(stage, width, height, pixel = 1.2){
  const canvas = stage.querySelector('canvas'), over = document.createElement('canvas'); over.style.pointerEvents = 'none'; canvas.after(over);
  const s = { scale: 1, g: canvas.getContext('2d'), t: over.getContext('2d') };
  canvas.width = Math.round(width / pixel); canvas.height = Math.round(height / pixel);
  function fit(){
    const css = getComputedStyle(stage.parentElement), n = (k) => parseFloat(css[k]);
    const u = Math.min((stage.parentElement.clientWidth - n('paddingLeft') - n('paddingRight')) / width, (stage.parentElement.clientHeight - n('paddingTop') - n('paddingBottom')) / height);
    const ratio = Math.min(2, devicePixelRatio || 1);
    stage.style.width = `${width * u}px`; stage.style.height = `${height * u}px`; stage.style.setProperty('--u', `${u}px`);
    over.width = Math.round(width * u * ratio); over.height = Math.round(height * u * ratio);
    s.scale = over.width / width;
  }
  addEventListener('resize', fit); fit();
  s.start = () => {
    s.g.setTransform(1 / pixel, 0, 0, 1 / pixel, 0, 0); s.g.globalAlpha = 1;
    s.t.setTransform(1, 0, 0, 1, 0, 0); s.t.clearRect(0, 0, over.width, over.height); s.t.setTransform(s.scale, 0, 0, s.scale, 0, 0);
  };
  return s;
}

/* 合成音だけの小さな音源。sounds は { 名前: (tone, 値) => tone(始まりHz, 終わりHz, 秒, 波形, 大きさ, 遅れ) } */
function KitAudio(volume, sounds = {}){
  let ctx, master, voices = 0;
  const last = {};
  function unlock(){
    if(!ctx){
      const Context = window.AudioContext || window.webkitAudioContext;
      if(!Context) return;
      ctx = new Context(); master = ctx.createGain();
      master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    }
    ctx.resume(); master.gain.value = volume() * 0.5;
  }
  function tone(from, to, length, type = 'square', level = 0.25, delay = 0){
    if(!ctx || voices >= 8) return;
    const osc = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(g).connect(master); voices++; osc.onended = () => { voices--; };
    osc.start(t); osc.stop(t + length + 0.02);
  }
  function sound(name, value){
    const now = performance.now();
    if(!sounds[name] || !volume() || now - (last[name] || -99) < 50) return; // 同じ音の重なりすぎを防ぐ
    last[name] = now; sounds[name](tone, value);
  }
  return { unlock, sound };
}
