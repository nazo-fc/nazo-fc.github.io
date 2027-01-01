/* SHATTER DRIVE の画面側。入力を core.js に渡し、お知らせ（W.events）から絵と音を出す */
(() => {
  const K = ShatterCore, D = K.D, Art = ShatterArt, $ = (q) => document.querySelector(q), app = $('#app'), box = $('#stage'), view = $('#view'), over = $('#over'), g = view.getContext('2d'), T = over.getContext('2d');
  const query = new URLSearchParams(location.search), DEBUG = query.has('debug'), fixed = /^\d{1,9}$/.test(query.get('seed') || '') ? Number(query.get('seed')) : null, calm = matchMedia('(prefers-reduced-motion:reduce)');
  let run = null, W = null, owed = 0, clock = 0, speed = 1, beat = 0, step = 0, input = { x: null, dir: 0, launch: false, drive: false }, keys = new Set();
  let bits = [], rings = [], arcs = [], pops = [], trail = [], shake = 0, flash = 0, lit = 0, banner = 0, shout = null, saved = '';

  const notes = [0, 0, 7, 0, 3, 3, 10, 3, 5, 5, 12, 5, 3, 7, 10, 7], lead = [12, 15, 19, 15, 12, 19, 22, 19, 17, 20, 24, 20, 15, 19, 22, 24], hz = (n, base = 110) => base * 2 ** (n / 12);
  const kit = Kit({
    ranking: 'shatterdrive', key: 'shatterDrive', title: ['SHATTER', 'DRIVE'], billing: '～解体屋、街を丸ごとぶっ壊す～', hero: ['kaitai', 4], lead: '鉄球を打ち返せ。爆弾で一気に吹き飛ばせ', quick: true, quitText: 'タイトルに戻りますか？今の面のはじめから、あとで続きを遊べます。',
    help: ['<b>指で横になぞる</b>（マウス、←→キーも可）と板が動く。鉄球を落とさず、ブロックを全部壊せば次の面へ。', '板の<b>まん中</b>か<b>左右の黄色い帯</b>で返すとジャスト返球。エネルギーが大きくたまり、次の一撃が強くなる。', 'エネルギー60で<b>ドライブ</b>。3.5秒間、壊したブロックを突き抜け、まわりも巻きこむ。ボタン、Space、Shift、右クリックで発動。', '爆弾はまわりを、電波塔は近くの塔を巻きこむ。ミラーボールは子球を出す。<b>続けて壊すほど高得点</b>。', '面をクリアするたび、能力を1つ選ぶ。全10面。残機は3つ。'],
    best: (d) => d.best.score ? `自己ベスト ${d.best.score.toLocaleString('en-US')}（${d.best.won ? '全面クリア' : `${d.best.stage}面`}）` : '全10面。街をさら地にしろ',
    defaults: { best: { score: 0, stage: 0, won: false }, stats: { runs: 0, wins: 0, combo: 0, chain: 0 }, open: 1, run: null, settings: { level: 'normal', easy: false, music: true, shake: true, flash: true, line: true } },
    flags: [['music', '音楽'], ['shake', '画面のゆれ'], ['flash', '光る演出'], ['line', '落ちる場所の予告']],
    sounds: {
      return: (t) => t(520, 560, 0.05, 'square', 0.18), perfect: (t) => { t(1180, 1560, 0.1, 'square', 0.2); t(1760, 2300, 0.12, 'triangle', 0.25, 0.04); }, wall: (t) => t(300, 290, 0.03, 'square', 0.07), clang: (t) => t(900, 700, 0.06, 'square', 0.12), hit: (t) => t(210, 150, 0.07, 'square', 0.2),
      break: (t, n) => { const f = hz([0, 2, 4, 7, 9][n % 5] + 12 * Math.min(2, Math.floor(n / 5)), 330); t(f, f * 0.7, 0.08, 'square', 0.18); t(f * 3, f, 0.05, 'sawtooth', 0.1); }, blast: (t) => { t(190, 32, 0.32, 'sawtooth', 0.4); t(90, 28, 0.36, 'square', 0.28); }, bolt: (t) => t(1900, 300, 0.1, 'sawtooth', 0.14), spawn: (t) => t(700, 1400, 0.07, 'triangle', 0.16),
      drive: (t) => { t(120, 900, 0.3, 'sawtooth', 0.3); [523, 784, 1047].forEach((f, i) => t(f, f, 0.14, 'square', 0.16, 0.08 + i * 0.05)); }, lost: (t) => { t(420, 60, 0.5, 'triangle', 0.4); }, clear: (t) => [523, 659, 784, 1047, 1319].forEach((f, i) => t(f, f, 0.12, 'square', 0.18, i * 0.08)), boss: (t) => [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => t(f, f, 0.16, 'square', 0.18, i * 0.09)),
      open: (t) => t(300, 1200, 0.2, 'square', 0.18), card: (t) => [784, 1175].forEach((f, i) => t(f, f, 0.08, 'square', 0.18, i * 0.07)), combo: (t) => [1047, 1319, 1568].forEach((f, i) => t(f, f, 0.07, 'triangle', 0.25, i * 0.04)), record: (t) => [784, 988, 1175].forEach((f, i) => t(f, f, 0.15, 'triangle', 0.3, i * 0.1)), count: (t) => t(440, 440, 0.06, 'triangle'),
      bgm: (t, n) => { const down = W && W.boss ? -2 : 0, hot = W && W.combo >= 8, root = notes[n % 16]; t(hz(root + down), hz(root + down), 0.1, 'square', 0.07); if(n % 2 && (hot || (W && W.drive))) t(hz(lead[n % 16] + down, 220), hz(lead[n % 16] + down, 220), 0.07, 'triangle', 0.08); }
    },
    count: { resume: 1 }, endDelay: 900, begin, tick, draw, hide(){ keys.clear(); Object.assign(input, { dir: 0, launch: false, drive: false }); drag = null; owed = 0; }, change: () => sync()
  });
  const set = kit.data.settings; if(!Object.hasOwn(D.level, set.level) || (set.level === 'challenge' && !kit.data.stats.wins)) set.level = 'normal';
  kit.data.open = Math.max(1, Math.min(10, Math.floor(kit.data.open))); if(K.check(kit.data.run)) kit.data.run = null;

  /* ---------- 進行 ---------- */
  function begin(o = {}){
    const old = kit.data.run; if(o.resume && !K.check(old)) run = structuredClone(old); else run = K.createRun({ seed: fixed ?? (Math.random() * 2 ** 31 | 0), level: set.level, easy: set.easy, stage: o.practice || 1, practice: !!o.practice });
    if(run.phase === 'STAGE') enter(); else W = K.createStage({ ...run, phase: 'STAGE' });
  }
  function enter(){ W = K.createStage(run); owed = 0; bits = []; rings = []; arcs = []; pops = []; trail = []; shout = null; banner = 2; input.x = null; input.launch = input.drive = false; keep(); sync(); }
  function keep(){ if(!run.practice) kit.data.run = structuredClone(run); kit.data.open = Math.max(kit.data.open, run.practice ? 1 : run.stage); kit.save(); }
  function tick(dt){
    if(!run || run.phase !== 'STAGE') return; owed += dt * speed * D.hz; if(owed > 30 * speed) owed = 30; // 固まった分は進めない
    input.dir = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0) + stick(); if(input.dir) input.x = null;
    while(owed >= 1 && !W.result){ owed--; K.step(W, input); input.launch = input.drive = false; for(const e of W.events) react(e); }
    const main = W.balls.find((b) => b.main); if(main && W.phase !== 'READY'){ trail.push([main.x, main.y]); if(trail.length > 12) trail.shift(); }else trail = [];
    if(set.music){ beat += dt; const len = W.boss ? 0.125 : 0.14; if(beat > len){ beat = beat > 0.5 ? 0 : beat - len; kit.sound('bgm', step++); } }
    if(W.result){ K.finishStage(run, W); if(run.phase === 'REWARD'){ keep(); sync(); }else finish(); }
  }
  function finish(){
    const d = kit.data, won = run.phase === 'WIN', free = run.practice || run.easy || fixed !== null, record = !run.practice && run.score > d.best.score, s = run.stats; if(!run.practice) d.run = null;
    if(record) d.best = { score: run.score, stage: run.stage, won }; if(!run.practice){ d.stats.runs++; if(won) d.stats.wins++; } d.stats.combo = Math.max(d.stats.combo, s.combo); d.stats.chain = Math.max(d.stats.chain, s.chain);
    const build = Object.keys(run.build).map((id) => D.ability[id].name); sync();
    kit.finish({ ranked: !free, headline: won ? '街、消滅！！' : run.practice ? (W.result === 'clear' ? '練習クリア' : '練習おわり') : `${run.stage}面で力尽きた`, score: Math.min(1e6, run.score), record, note: record ? '新記録！' : run.practice ? '練習は記録に残りません' : run.easy ? 'かんたんモードは歴代に載りません' : `自己ベスト ${d.best.score.toLocaleString('en-US')}`,
      stats: [['最大コンボ', s.combo], ['最大連鎖', s.chain], ['ジャスト', s.returns ? `${Math.round(s.perfects / s.returns * 100)}%` : '—'], ['時間', `${Math.floor(s.time / 60)}分${Math.round(s.time % 60)}秒`], ['能力', build.length ? build.join('、') : 'なし']] });
  }

  /* ---------- 能力・ルート・設定の窓 ---------- */
  const make = (cls) => { const s = document.createElement('section'); s.className = `overlay ${cls}`; s.hidden = true; app.append(s); return s; }, choice = make('wide'), setup = make('');
  const ranks = { normal: '', rare: 'レア', fusion: '融合' };
  function sync(){ // 今の場面に合った窓を出す
    const open = kit.state === 'play' && run && ['REWARD', 'ROUTE'].includes(run.phase), key = open ? `${run.stage}${run.phase}` : ''; if(typeof choice !== 'undefined'){ choice.hidden = !open; if(key && key !== saved) fill(); saved = key; if(kit.state !== 'title') setup.hidden = true; }
    const r = $('[data-sd=resume]'); if(r){ const ok = !!kit.data.run; r.hidden = !ok; if(ok) r.textContent = `続きから（${kit.data.run.stage}面${kit.data.run.phase === 'STAGE' ? '' : 'クリア'}）`; }
  }
  const builds = () => { const l = Object.entries(run.build); return l.length ? l.map(([id, n]) => `${D.ability[id].name}${D.ability[id].max > 1 ? n : ''}`).join('　') : 'まだなし'; };
  function card(id, i){
    if(!D.ability[id]) return `<button type="button" class="card" data-pick="${i}"><b>${id === 'HEAL' ? '出前を取る' : '栄養ドリンク'}</b><br />${id === 'HEAL' ? `残機 +1（今 ${run.lives}）` : `エネルギー +${D.energy.skip}（今 ${run.energy}）`}</button>`;
    const a = D.ability[id], n = run.build[id] || 0; return `<button type="button" class="card ${a.rare}" data-pick="${i}"><i>${a.kind}${ranks[a.rare] ? `・${ranks[a.rare]}` : ''}</i><b>${a.name}</b> ${a.max > 1 ? `Lv${n}→${n + 1}` : ''}<br />${n ? `<small>今: ${a.text[n - 1]}</small><br />` : ''}${a.text[n]}${a.needs ? `<br /><small>（${a.needs.map((k) => D.ability[k].name).join('＋')}）</small>` : ''}</button>`;
  }
  function fill(){
    if(run.phase === 'REWARD') choice.innerHTML = `<div class="panel"><h2>${run.stage}面クリア！ 能力を選べ</h2><p class="build">いまの能力: ${builds()}</p><div class="cards">${run.offers.map(card).join('')}</div><div class="buttons"><button type="button" data-pick="-1">取らない（エネルギー+${D.energy.skip}）</button></div></div>`;
    else{ const n = run.stage + 1, s = D.stages[n - 1]; choice.innerHTML = `<div class="panel"><h2>次は${n}面「${s.place}」</h2><p>どっちの道で行く？</p><div class="cards"><button type="button" class="card" data-route="normal"><b>ふつうの道</b><br />いつもの固さ</button><button type="button" class="card rare" data-route="elite"><i>危険</i><b>裏通り</b><br />固いブロックが増える。得点1.15倍、クリアでレア以上の能力が1枚は出る</button></div></div>`; }
    choice.scrollTop = 0; const wait = [...choice.querySelectorAll('button')]; wait.forEach((b) => { b.disabled = true; }); setTimeout(() => { wait.forEach((b) => { b.disabled = false; }); if(!choice.hidden && wait[0].isConnected) wait[0].focus({ preventScroll: true }); }, 350); // なぞった指で選ばないように
  }
  choice.addEventListener('click', (e) => { const b = e.target.closest('button'); if(!b) return; const ok = b.dataset.pick !== undefined ? K.choose(run, Number(b.dataset.pick)) : K.route(run, b.dataset.route); if(!ok) return; kit.sound('card'); if(run.phase === 'STAGE') enter(); else{ keep(); sync(); } });
  function options(){
    const wins = kit.data.stats.wins; setup.innerHTML = `<div class="panel"><h2>むずかしさと練習</h2><label class="set">むずかしさ<select name="level">${Object.entries(D.level).map(([k, l]) => `<option value="${k}" ${set.level === k ? 'selected' : ''} ${k === 'challenge' && !wins ? 'disabled' : ''}>${l.name}（得点${l.score}倍）${k === 'challenge' && !wins ? ' 全面クリアで解放' : ''}</option>`).join('')}</select></label><label class="set">かんたんモード（おそい球、広い板、残機+1）<input type="checkbox" name="easy" ${set.easy ? 'checked' : ''} /></label><p class="dim">かんたんモードは歴代トップ10に載りません</p><h2>練習する面</h2><div class="stagebtns">${D.stages.map((s, i) => `<button type="button" data-stage="${i + 1}" ${i + 1 > kit.data.open ? 'disabled' : ''} aria-label="${i + 1}面">${i + 1}</button>`).join('')}</div><div class="buttons"><button type="button" class="main" data-sd="closeSetup">閉じる</button></div></div>`; setup.hidden = false; setup.querySelector('.main').focus({ preventScroll: true });
  }
  setup.addEventListener('change', (e) => { const t = e.target; if(t.name === 'level') set.level = t.value; if(t.name === 'easy') set.easy = t.checked; kit.save(); });
  setup.addEventListener('click', (e) => { const b = e.target.closest('[data-stage]'); if(b){ kit.unlock(); setup.hidden = true; kit.begin({ practice: Number(b.dataset.stage) }); } });
  { const row = $('[data-do=start]').parentElement; row.insertAdjacentHTML('afterbegin', '<button type="button" data-sd="resume" hidden></button>'); row.insertAdjacentHTML('afterend', '<div class="buttons"><button type="button" data-sd="options">むずかしさ・練習</button></div>'); }
  app.addEventListener('click', (e) => { const b = e.target.closest('[data-sd]'); if(!b) return; kit.unlock(); ({ resume: () => kit.begin({ resume: true }), options, closeSetup: () => { setup.hidden = true; } })[b.dataset.sd](); });

  /* ---------- お知らせ → 絵と音 ---------- */
  const colors = { B01: ['#e87858', '#ffc0a0'], B02: ['#78a8f0', '#e0f0ff'], B03: ['#a8b0c0', '#fff'], B04: ['#ff6a20', '#ffe14a'], B05: ['#ff7ac0', '#7ae0ff'], B06: ['#48a0f0', '#80f0ff'], B07: ['#48c870', '#ffd21a'], B08: ['#ffe080', '#fff'], SEG: ['#ffd21a', '#fff'], SHELL: ['#ff90c8', '#fff'], NODE: ['#80f0ff', '#fff'], CORE: ['#ff3060', '#ffe14a'] };
  function burst(x, y, n, [a, b], power = 1){ const cap = calm.matches ? 60 : 260; for(let i = 0; i < n && bits.length < cap; i++){ const w = Math.random() * 7, v = (60 + Math.random() * 220) * power; bits.push({ x: x + (Math.random() - 0.5) * 50, y: y + (Math.random() - 0.5) * 20, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 60, s: 3 + Math.floor(Math.random() * 3) * 2, color: i % 3 ? a : b, life: 0.35 + Math.random() * 0.35 }); } }
  const jolt = (n) => { if(set.shake && !calm.matches) shake = Math.max(shake, n); }, ranksUp = { 3: 'いいね！', 8: 'ドカドカ！', 16: '爆進！！', 30: '大崩壊！！', 50: '街、消滅！！！' };
  function react(e){
    if(['return', 'perfect', 'clang', 'spawn', 'drive', 'lost', 'open'].includes(e.type)) kit.sound(e.type); if(e.type === 'wall') kit.sound('wall');
    if(e.type === 'hit'){ kit.sound('hit'); burst(e.x, e.y, 4, ['#fff', '#c0c4d0'], 0.6); }
    if(e.type === 'perfect'){ lit = 0.25; jolt(1); pops.push({ text: 'ジャスト！', x: Math.max(320, Math.min(960, e.x)), y: 590, life: 0.5, size: 24, color: '#ffe14a' }); }
    if(e.type === 'return') lit = Math.max(lit, 0.1);
    if(e.type === 'break'){ kit.sound('break', Math.min(14, e.combo - 1)); burst(e.x, e.y, D.block[e.block].armor ? 14 : 8, colors[e.block]); jolt(D.block[e.block].armor ? 2 : 1); if(e.points) pops.push({ text: String(e.points), x: e.x, y: e.y, life: 0.45, size: 18, color: '#fff' }); if(pops.length > 16) pops.shift(); if(ranksUp[e.combo]){ shout = { text: ranksUp[e.combo], life: 0.6 }; kit.sound('combo'); if(e.combo >= 16){ flash = 0.16; jolt(5); } } }
    if(e.type === 'blast'){ kit.sound('blast'); rings.push({ x: e.x, y: e.y, r: e.r, life: 0.3, max: 0.3, color: '#ffe14a' }); burst(e.x, e.y, 12, ['#ff6a20', '#ffe14a'], 1.5); jolt(4); kit.buzz(30); }
    if(e.type === 'arc'){ if(e.how === 'bolt') kit.sound('bolt'); arcs.push({ ...e, life: 0.18 }); if(arcs.length > 40) arcs.shift(); }
    if(e.type === 'drive'){ rings.push({ x: e.x, y: e.y, r: 130, life: 0.35, max: 0.35, color: '#80f0ff' }); jolt(4); flash = 0.12; kit.buzz(40); }
    if(e.type === 'save') pops.push({ text: '反磁場！', x: Math.max(320, Math.min(960, e.x)), y: 600, life: 0.8, size: 30, color: '#80f0ff' });
    if(e.type === 'lost'){ rings.push({ x: e.x, y: 655, r: 90, life: 0.4, max: 0.4, color: '#ff5040' }); kit.buzz(90); }
    if(e.type === 'collapse') burst(e.x, e.y, 10, ['#ffd21a', '#fff'], 1.3); if(e.type === 'bossdown'){ flash = 0.2; jolt(7); for(let i = 0; i < 5; i++) rings.push({ x: e.x, y: e.y, r: 120 + i * 90, life: 0.4 + i * 0.1, max: 0.4 + i * 0.1, color: i % 2 ? '#ff6a20' : '#ffe14a' }); }
    if(e.type === 'clear'){ kit.sound(e.boss ? 'boss' : 'clear'); shout = { text: e.boss ? '撃破！！' : 'クリア！！', life: 0.9 }; } if(e.type === 'gate') shout = { text: '扉が開いた！', life: 0.8 }; if(e.type === 'open') shout = { text: '弱点が開いた！', life: 0.8 }; if(e.type === 'warn') shout = { text: '外装が動くぞ！', life: 0.9 }; if(e.type === 'phase') shout = { text: e.n === 2 ? '光る塔を壊せ！' : '最後の悪あがき！', life: 1 }; if(e.type === 'empty') shout = { text: 'エネルギー不足', life: 0.5 };
  }

  /* ---------- 画面の大きさ ---------- */
  let L = { w: 1280, h: 720, ox: 0, oy: 0, tall: false, u: 1, k: 1 };
  function fit(){
    const css = getComputedStyle(app), w = app.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), h = app.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom), tall = h > w * 1.1;
    L = tall ? { w: 820, h: Math.round(Math.max(1060, Math.min(1640, 820 * h / w))), ox: -230, oy: 96, top: 0, tall } : { w: 1280, h: 720, ox: 0, oy: 0, tall }; if(tall){ L.top = Math.round(Math.max(0, L.h - 1180) * 0.4); L.oy += L.top; } const u = Math.min(w / L.w, h / L.h), d = Math.min(2, devicePixelRatio || 1); L.u = u; box.classList.toggle('tall', tall);
    box.style.width = `${L.w * u}px`; box.style.height = `${L.h * u}px`; box.style.setProperty('--u', `${u}px`); box.style.setProperty('--top', `${(L.top || 0) * u}px`); view.width = L.w / 2; view.height = Math.round(L.h / 2); over.width = Math.round(L.w * u * d); over.height = Math.round(L.h * u * d); L.k = over.width / L.w;
  }
  addEventListener('resize', fit); fit();

  /* ---------- 描画 ---------- */
  const text = (t, x, y, size, color, align) => Retro.text(T, t, x, y, size, color, align), rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const flats = Array.from({ length: 14 }, (_, i) => ({ x: 240 + i * 60, w: 60, h: 70 + (i * 53 % 7) * 26 }));
  function town(){ // 夜の街。鉄球より目立たないよう暗くする
    rect(D.left, D.top, 800, 616, '#0c1030'); for(let i = 0; i < 40; i++) rect(D.left + (i * 197) % 790, D.top + (i * 131) % 380, 2, 2, '#303868'); rect(930, 100, 44, 44, '#282c58'); rect(938, 92, 28, 60, '#282c58'); rect(922, 108, 60, 28, '#282c58');
    for(const f of flats){ const left = Math.min(f.w, 1040 - f.x), hh = f.h * (1 - 0.06 * ((W && W.stage) || 1)); if(left <= 0) continue; rect(f.x, 680 - hh, left - 4, hh, '#161a42'); for(let y = 680 - hh + 12; y < 660; y += 22) for(let x = f.x + 8; x < f.x + left - 14; x += 16) if((x * 3 + y * 7 | 0) % 5 < 2) rect(x, y, 8, 10, '#2c2c54'); }
  }
  function block(k, now){ if(k.type === 'CORE'){ const B = W.boss, open = B.open && !B.calm; g.drawImage(Art.face(B.kind, open), k.x - 75, k.y - 33, 150, 66); if(k.hit && now - k.hit < 8){ g.globalAlpha = 0.6; rect(k.x - 75, k.y - 33, 150, 66, '#fff'); g.globalAlpha = 1; } return; } const dim = k.type === 'NODE' && !k.lit; if(dim) g.globalAlpha = 0.35; g.drawImage(Art.block(k), Math.round(k.x - 36), Math.round(k.y - 15), 72, 30); g.globalAlpha = 1; if(k.hit && now - k.hit < 8){ g.globalAlpha = 0.5; rect(k.x - 36, k.y - 15, 72, 30, '#fff'); g.globalAlpha = 1; } }
  function ring(x, y, r, color, w){ g.strokeStyle = Retro.INK; g.lineWidth = w + 4; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, 7); g.stroke(); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
  function pad(){
    const p = W.pad, x = p.x - p.w / 2, y = p.y - p.h / 2, hot = W.drive > 0, more = [0, 0.035, 0.06, 0.085][K.lv(W, 'I01')], z = D.perfect; rect(x - 2, y - 2, p.w + 4, p.h + 4, Retro.INK); rect(x, y, p.w, p.h, hot ? '#30c8f0' : '#d8dcec'); rect(x, y + 10, p.w, 8, hot ? '#1880b8' : '#8890b0');
    for(const [a, b] of [[-z.center - more, z.center + more], [z.low - more, z.high + more], [-z.high - more, -z.low + more]]){ const l = p.x + a * p.w / 2, w = (b - a) * p.w / 2; rect(l, y, w, 10, lit > 0.12 ? '#fff' : '#ffd21a'); rect(l, y + 10, w, 4, '#e07808'); } if(lit > 0) rect(x, y - 2, p.w, 3, '#fff'); rect(x - 2, y - 2, 6, p.h + 4, '#e02a3a'); rect(x + p.w - 4, y - 2, 6, p.h + 4, '#e02a3a');
  }
  function balls(){
    for(const b of W.balls) if(!b.main){ rect(b.x - 5, b.y - 5, 10, 10, Retro.INK); rect(b.x - 3, b.y - 3, 6, 6, '#ff9ad8'); }
    const m = W.balls.find((b) => b.main); if(!m) return; trail.forEach(([x, y], i) => { const s = 2 + i * 0.9; g.globalAlpha = 0.12 + i * 0.05; rect(x - s / 2 - 1, y - s / 2 - 1, s + 2, s + 2, W.drive ? '#40e0ff' : W.help ? '#ffe14a' : '#88a0e0'); }); g.globalAlpha = 1;
    const r = W.drive ? 13 : 11; g.fillStyle = Retro.INK; g.beginPath(); g.arc(m.x, m.y, r + 1, 0, 7); g.fill(); g.fillStyle = W.edge > 0 ? '#ffe14a' : '#40e0ff'; g.beginPath(); g.arc(m.x, m.y, r - 1, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(m.x, m.y, 7, 0, 7); g.fill();
  }
  function guideLines(){
    const m = W.balls.find((b) => b.main); if(!m) return; const dots = (line, color, gapSize, max) => { let run = 0, left = max; for(let i = 1; i < line.length && left > 0; i++){ const [a, b] = [line[i - 1], line[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]); for(let d = gapSize - run; d < n && left > 0; d += gapSize, left--) rect(a[0] + (b[0] - a[0]) * d / n - 2, a[1] + (b[1] - a[1]) * d / n - 2, 4, 4, color); run = (run + n) % gapSize; } };
    if(W.phase === 'READY') dots(K.trace(W, m.x, m.y, K.launchAngle(W), m.r, K.lv(W, 'M03') ? 3 : 0).line, '#fff', 22, K.lv(W, 'M03') ? 70 : 14);
    else if(set.line && m.vy > 0 && W.phase === 'PLAYING'){ const l = K.trace(W, m.x, m.y, K.angleOf(m), m.r, 1).line, e = l[l.length - 1]; for(let i = 1; i < l.length; i++) if(l[i][1] >= 611){ const [a, b] = [l[i - 1], l[i]], x = a[0] + (b[0] - a[0]) * (611 - a[1]) / (b[1] - a[1] || 1); rect(x - 12, 652, 24, 4, '#ffe14a'); rect(x - 2, 644, 4, 12, '#ffe14a'); break; } }
  }
  function gauge(x, y, w, h, tall){ const on = W.energy >= D.energy.cost, v = W.drive ? W.drive / K.ticks(D.drive.time + K.lv(W, 'K03') * 0.8) : W.energy / 100, c = W.drive ? '#40e0ff' : on ? '#ffe14a' : '#ff9a2a'; rect(x - 4, y - 4, w + 8, h + 8, '#fff'); rect(x - 2, y - 2, w + 4, h + 4, Retro.INK); if(tall) rect(x, y + h * (1 - v), w, h * v, c); else rect(x, y, w * v, h, c); if(!W.drive){ if(tall) rect(x, y + h * 0.4, w, 2, '#fff'); else rect(x + w * 0.6, y, 2, h, '#fff'); } }
  const five = (n) => n.toLocaleString('en-US');
  function bossHud(x, y, w){ const B = W.boss, c = W.blocks[B.core], now = c.dead ? 0 : c.hp; rect(x - 3, y - 3, w + 6, 18, '#fff'); rect(x, y, w, 12, Retro.INK); rect(x, y, w * now / c.max, 12, B.open ? '#ff3060' : '#8878a0'); return B.calm ? '…' : B.kind === 'crucible' ? (B.open ? `弱点 ${(B.left / 120).toFixed(1)}` : B.left ? `開くまで ${(B.left / 120).toFixed(1)}` : `外装あと${Math.max(0, D.crucible.need - W.blocks.filter((k) => k.type === 'SEG' && k.dead).length)}`) : B.phase === 1 ? (B.open ? '弱点が丸見え' : '片側の殻を4つ') : B.phase === 2 ? (B.open ? `弱点 ${(B.left / 120).toFixed(1)}` : B.back ? `塔まで ${(B.back / 120).toFixed(1)}` : '光る塔を壊せ') : B.dir > 0 ? '右へ移動 →' : '← 左へ移動'; }
  function draw(state, dt){
    clock += dt; const going = ['play', 'ending'].includes(state); g.setTransform(0.5, 0, 0, 0.5, 0, 0); g.imageSmoothingEnabled = false; T.setTransform(1, 0, 0, 1, 0, 0); T.clearRect(0, 0, over.width, over.height); T.setTransform(L.k, 0, 0, L.k, 0, 0);
    rect(0, 0, L.w, L.h, '#1c1440'); for(let y = 0; y < L.h; y += 32) for(let x = y / 32 % 2 * 32; x < L.w; x += 64) rect(x, y, 32, 32, '#221a4c');
    const shown = W && !['title', 'help', 'ranking'].includes(state); $('#pause').hidden = !shown; $('#fire').hidden = !shown;
    if(!W) return; if(!shown){ g.save(); g.translate(L.ox, L.oy); town(); g.restore(); return; }
    if(going){ for(const l of [rings, arcs, pops]) for(const p of l) p.life -= dt; rings = rings.filter((p) => p.life > 0); arcs = arcs.filter((p) => p.life > 0); pops = pops.filter((p) => p.life > 0); for(const b of bits){ b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 700 * dt; } bits = bits.filter((b) => b.life > 0); shake = Math.max(0, shake - dt * 45); flash = Math.max(0, flash - dt); lit = Math.max(0, lit - dt); if(shout && (shout.life -= dt) <= 0) shout = null; if(banner > 0 && (W.phase !== 'READY' || banner > 1.99 || run.phase === 'STAGE')) banner -= W.phase === 'READY' ? dt * 0.8 : dt * 4; }
    const jx = Math.round((Math.random() - 0.5) * shake), jy = Math.round((Math.random() - 0.5) * shake);
    g.save(); g.translate(L.ox, L.oy); g.save(); g.beginPath(); g.rect(D.left, D.top, 800, 616); g.clip(); g.translate(jx, jy); town(); g.translate(-jx, -jy); for(const k of W.blocks) if(!k.dead) block(k, W.tick);
    if(W.boss && W.boss.warn > 0 && W.tick % 20 < 10) for(const k of W.blocks) if(k.type === 'SEG' && !k.dead) rect(k.x - 36, k.y - 15, 72, 4, '#fff');
    if(W.rescued) for(const k of W.blocks) if(k.type === 'B07' && !k.dead && W.tick % 40 < 20){ g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(k.x - 38, k.y - 17, 76, 34); }
    for(const r of rings) ring(r.x, r.y, r.r * (1 - r.life / r.max * 0.8), r.color, 5); for(const a of arcs) if(a.how === 'bolt'){ for(const [c, w] of [[Retro.INK, 7], ['#80f0ff', 3]]){ g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(a.x0, a.y0); for(let i = 1; i < 5; i++) g.lineTo(a.x0 + (a.x - a.x0) * i / 5 + (i % 2 ? 9 : -9), a.y0 + (a.y - a.y0) * i / 5 + (i % 2 ? -7 : 7)); g.lineTo(a.x, a.y); g.stroke(); } }
    for(const b of bits) rect(b.x + jx - b.s / 2, b.y + jy - b.s / 2, b.s, b.s, b.color); guideLines(); pad(); balls(); g.restore();
    const edge = W.drive ? '#40e0ff' : W.combo >= 16 ? '#ff6a20' : '#ffd21a'; for(const [x, y, w, h] of [[D.left - 8, D.top - 8, 816, 8], [D.left - 8, D.top - 8, 8, 624], [D.right, D.top - 8, 8, 624]]){ rect(x - 2, y - 2, w + 4, h + 4, Retro.INK); rect(x, y, w, h, edge); } if(flash > 0 && set.flash){ g.globalAlpha = Math.min(0.35, flash * 2); rect(D.left, D.top, 800, 616, '#fff'); g.globalAlpha = 1; } g.restore();
    // 文字
    const s = D.stages[W.stage - 1], life = Math.max(0, W.lives), hearts = '●'.repeat(life) + '○'.repeat(Math.max(0, D.lives - life)), combo = W.combo > 1 ? `${W.combo}コンボ` : '', list = Object.entries(W.build);
    if(L.tall){ T.save(); T.translate(0, L.top); text(`${W.stage}面 ${s.place}${W.kind === 'elite' ? '★' : ''}`, 14, 36, 28, '#ffb8e0'); text(five(W.score), 14, 92, 48, '#fff'); text(`鉄球 ${hearts}`, 400, 36, 26, '#80f0ff'); if(combo) text(combo, 400, 88, 40, '#ffe14a'); gauge(20, 806 + L.top, 780, 30); text(W.drive ? 'ドライブ中！' : W.energy >= 60 ? 'ドライブ いける！' : `エネルギー ${W.energy}/60`, 30, 830, 24, '#fff'); if(list.length) list.forEach(([id, n], i) => { if(i < 12) text(`${D.ability[id].name}${D.ability[id].max > 1 ? n : ''}`, 24 + (i % 2) * 220, 880 + Math.floor(i / 2) * 32, 22, '#d8d0f4'); }); text('← ここをなぞる →', 30, L.h - L.top - 40, 30, '#8878c8'); if(W.boss){ const t = bossHud(410, 128 + L.top, 300); text(t, 14, 142, 26, '#ff9ad8'); } T.restore(); }
    else{ text(`${W.stage}面`, 16, 44, 36, '#ffe14a'); text(s.place + (W.kind === 'elite' ? '★' : ''), 16, 78, 24, '#ffb8e0'); text('とくてん', 16, 122, 20, '#d8d0f4'); text(five(W.score), 16, 160, 34, '#fff'); text('鉄球', 16, 204, 20, '#d8d0f4'); text(hearts, 16, 236, 28, '#80f0ff'); text('能力', 16, 284, 20, '#d8d0f4'); list.slice(0, 13).forEach(([id, n], i) => text(`${D.ability[id].name}${D.ability[id].max > 1 ? n : ''}`, 16, 314 + i * 28, 20, '#fff')); if(combo){ text(String(W.combo), 1064, 130, 56, '#ffe14a'); text('コンボ', 1064, 160, 24, '#ffe14a'); } gauge(1076, 210, 40, 260, true); text(W.drive ? 'ドライブ' : W.energy >= 60 ? 'いける！' : `${W.energy}`, 1130, 250, 26, W.energy >= 60 || W.drive ? '#ffe14a' : '#fff'); text('/60', 1130, 282, 20, '#d8d0f4'); if(W.boss){ const t = bossHud(440, 30, 300); text(t, 760, 44, 24, '#ff9ad8'); } }
    T.save(); T.translate(L.ox, L.oy); for(const p of pops) text(p.text, p.x, p.y - (0.5 - p.life) * 30, p.size, p.color, 'center'); if(shout) text(shout.text, 640, 540, 48, '#ffe14a', 'center');
    if(state === 'play' && W.phase === 'READY' && run.phase === 'STAGE'){ if(banner > 0){ text(`${W.stage}面「${s.place}」`, 640, 400, 54, '#ffe14a', 'center'); text(s.lead, 640, 450, 28, '#fff', 'center'); } text(touch ? 'タップで発射' : 'クリックで発射', 640, 560, 30, Math.floor(clock * 2) % 2 ? '#fff' : '#ffe14a', 'center'); } if(W.rescue && W.phase === 'PLAYING') text('次の一撃が強い！', 640, 560, 26, '#80f0ff', 'center'); T.restore();
    const fire = $('#fire'), want = W.phase === 'READY' ? '発射' : 'ドライブ', up = W.phase === 'READY' || (W.energy >= 60 && !W.drive); if(fire.textContent !== want) fire.textContent = want; fire.classList.toggle('ready', up && state === 'play'); if(fire.disabled === up) fire.disabled = !up;
    if(DEBUG) text(`tick ${W.tick} 球${W.balls.length} 予約${W.queue.length} 残${K.remain(W)} 粒${bits.length}`, 10, L.h - 8, 16, '#fff');
  }

  /* ---------- 入力 ---------- */
  let drag = null, touch = matchMedia('(pointer:coarse)').matches; const playing = () => kit.state === 'play' && W && run.phase === 'STAGE', fire = () => { if(playing()) input[W.phase === 'READY' ? 'launch' : 'drive'] = true; };
  const logic = (e) => (e.clientX - box.getBoundingClientRect().left) / L.u - L.ox;
  box.addEventListener('pointerdown', (e) => { if(e.target.closest('button')) return; e.preventDefault(); kit.unlock(); touch = e.pointerType !== 'mouse'; if(!playing()) return; if(!touch){ input.x = logic(e); if(e.button === 2) input.drive = true; else if(W.phase === 'READY') input.launch = true; return; } if(!drag) drag = { id: e.pointerId, x: e.clientX, far: 0 }; });
  addEventListener('pointermove', (e) => { if(!playing()) return; if(e.pointerType === 'mouse'){ input.x = logic(e); return; } if(!drag || drag.id !== e.pointerId) return; const d = e.clientX - drag.x; drag.x = e.clientX; drag.far += Math.abs(d); const half = W.pad.w / 2; input.x = Math.max(D.left + half, Math.min(D.right - half, (input.x === null ? W.pad.x : input.x) + d / L.u * 1.35)); }); // 指の動きより少し大きく動く
  const lift = (e) => { if(!drag || drag.id !== e.pointerId) return; const tap = drag.far < 8 && e.type === 'pointerup'; drag = null; if(tap && playing() && W.phase === 'READY') input.launch = true; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  $('#fire').addEventListener('pointerdown', (e) => { e.preventDefault(); kit.unlock(); fire(); }); $('#fire').addEventListener('click', (e) => { if(!e.detail) fire(); }); $('#pause').addEventListener('click', () => kit.pause());
  const names = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  document.addEventListener('keydown', (e) => { if(e.target.closest('input,select') || !playing()) return; if(names[e.code]){ keys.add(names[e.code]); e.preventDefault(); }else if(['Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)){ e.preventDefault(); if(!e.repeat) fire(); } }); document.addEventListener('keyup', (e) => keys.delete(names[e.code]));
  const held = new Set(); function stick(){ const p = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if(!p) return 0; const press = (i) => { const on = p.buttons[i] && p.buttons[i].pressed, first = on && !held.has(i); if(on) held.add(i); else held.delete(i); return first; }; if(press(0) && W.phase === 'READY') input.launch = true; if(press(2)) input.drive = true; if(press(9)) kit.pause(); const a = p.axes[0] || 0; return Math.abs(a) > 0.18 ? a : 0; }

  if(DEBUG) window.GAME = { kit, K, get sim(){ return W; }, get run(){ return run; }, input, sync, set speed(v){ speed = v; }, auto(f){ const t = K.step; K.step = (w, i) => t(w, f ? f(w) : i); }, kill(){ run.score = W.score = this.score || W.score; W.lives = 1; W.saves = 0; if(W.phase === 'READY') K.step(W, { launch: true }); Object.assign(W.balls.find((b) => b.main), { y: 679, vy: 400, vx: 0 }); } };
  sync(); kit.run();
})();
