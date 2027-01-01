/* CARD & CAPITAL の画面側。状態を表示して、操作を core.js に渡すだけ */
(() => {
  const K = CapitalCore, R = K.RULES, $ = (q) => document.querySelector(q), app = $('#app'), ranking = $('#ranking'), dialog = $('#dialog');
  const DEBUG = new URLSearchParams(location.search).has('debug');
  const cr = (n) => `${n.toLocaleString('en-US')} Cr`, signed = (n) => `<span class="${n < 0 ? 'down' : 'up'}">${n < 0 ? '−' : '＋'}${Math.abs(n).toLocaleString('en-US')}</span>`;
  const styles = { careful: '慎重', standard: '標準', bold: '積極' };

  /* ---------- 保存 ---------- */
  const KEY = 'cardCapital', SAVE = `${KEY}.save`, OLD = `${KEY}.save.old`;
  let works = true;
  const get = (k) => { try{ return localStorage.getItem(k); }catch{ works = false; return null; } };
  const parse = (t) => { try{ return JSON.parse(t); }catch{ return null; } };
  const prefs = { volume: 0.6, speed: 250, large: false, hints: { card: true, market: true }, local: Object.fromEntries(Object.entries(R.local).map(([k, v]) => [k, v.on])), seasons: 0, wins: 0, best: 0 };
  { const p = parse(get(KEY)); if(p && typeof p === 'object') for(const k of Object.keys(prefs)) if(typeof p[k] === typeof prefs[k] && p[k] !== null) prefs[k] = p[k]; }
  if(!(prefs.volume >= 0 && prefs.volume <= 1)) prefs.volume = 0.6;
  for(const k of Object.keys(R.local)) if(typeof prefs.local[k] !== 'boolean') prefs.local[k] = R.local[k].on;
  if(![600, 250, 125, 0].includes(prefs.speed)) prefs.speed = 250;
  const put = (k, v) => { try{ localStorage.setItem(k, v); works = true; }catch{ works = false; } };
  const savePrefs = () => put(KEY, JSON.stringify(prefs));
  // 別の場所に書いて読み直し、正しければ入れ替える。直前の正常な1つは残す
  function save(){
    const text = JSON.stringify(G);
    try{
      localStorage.setItem(`${SAVE}.next`, text);
      if(localStorage.getItem(`${SAVE}.next`) !== text) throw new Error('verify');
      const now = localStorage.getItem(SAVE); if(now && !K.check(parse(now))) localStorage.setItem(OLD, now);
      localStorage.setItem(SAVE, text); localStorage.removeItem(`${SAVE}.next`); works = true;
    }catch{ works = false; }
  }
  const load = (k) => { const t = get(k); if(!t) return { state: 'none' }; const g = parse(t); return K.check(g) ? { state: 'broken' } : { state: 'ok', g }; };

  const audio = KitAudio(() => prefs.volume, {
    play: (t) => t(420, 300, 0.05, 'triangle', 0.3), clear: (t) => t(260, 200, 0.1, 'sine', 0.25), turn: (t) => t(660, 760, 0.07, 'triangle', 0.25), cut: (t) => [880, 1175].forEach((f, i) => t(f, f, 0.08, 'square', 0.16, i * 0.07)), revolution: (t) => [440, 330, 660].forEach((f, i) => t(f, f, 0.12, 'square', 0.15, i * 0.1)),
    good: (t) => [523, 659, 784].forEach((f, i) => t(f, f, 0.12, 'triangle', 0.3, i * 0.08)), bad: (t) => t(220, 140, 0.2, 'triangle', 0.3)
  });

  /* ---------- 状態 ---------- */
  let G = null, called = null, screen = 'title', picked = [], cursor = 0, keyboard = false, bid = null, timer = 0, notice = '';
  const me = () => G.players[0], nameOf = (i) => G.players[i].name;

  function act(){ save(); render(); schedule(); }
  function schedule(){
    clearTimeout(timer);
    if(!G || screen !== 'game' || G.phase !== 'CARD_PLAY' || !G.players[G.card.turn].cpu || dialog.open || document.hidden) return;
    const last = G.card.log[G.card.log.length - 1];
    timer = setTimeout(() => {
      do{ const n = G.card.log.length; K.cpuTurn(G); if(prefs.speed) voice(n); }while(!prefs.speed && G.phase === 'CARD_PLAY' && G.players[G.card.turn].cpu);
      picked = []; if(G.phase === 'CARD_PLAY' && G.card.turn === 0) audio.sound('turn'); if(G.phase === 'CARD_RESULT') audio.sound(me().rank <= 2 ? 'good' : 'bad');
      act();
    }, prefs.speed * (last && last.clear ? 2.5 : 1));
  }
  const voice = (from) => { for(const l of G.card.log.slice(from)) audio.sound(l.revolution || l.back ? 'revolution' : l.cut || l.lock ? 'cut' : l.clear ? 'clear' : l.pass ? '' : 'play'); };

  /* ---------- 部品 ---------- */
  const face = (c) => K.isJoker(c) ? '<i class="jk">JO<br />KER</i>' : `${K.RANKS[K.rankOf(c)]}<span>${K.SUITS[K.suitOf(c)]}</span>`;
  const red = (c) => K.isJoker(c) ? (c === 52 ? ' joker red' : ' joker') : [1, 2].includes(K.suitOf(c)) ? ' red' : '';
  const label = (c) => K.isJoker(c) ? 'ジョーカー' : `${['クラブ', 'ダイヤ', 'ハート', 'スペード'][K.suitOf(c)]}の${K.RANKS[K.rankOf(c)]}`;
  const bar = () => `<div class="bar"><b>第 ${G.round} / ${R.rounds} 期</b><span>景気 ${R.economies[G.economy]}</span><span>現金 ${cr(me().cash)}</span><span>総資産 ${cr(K.assets(me()))}</span><button type="button" data-do="menu">メニュー</button></div>`;
  const hint = (k, text) => prefs.hints[k] ? `<div class="hint"><p>${text}</p><button type="button" data-do="hint" data-v="${k}">閉じる</button></div>` : '';
  const warn = () => works ? '' : '<p class="down" role="status">このブラウザでは保存できません。閉じると続きから遊べません。</p>';
  const go = (text, extra = '') => `<div class="dock row end">${extra}<button type="button" class="main" data-do="next">${text}</button></div>`;
  const holdings = (p) => p.contracts.length ? p.contracts.map((c) => `${R.contracts[c.def].name}（あと${c.left}期）`).join('、') : 'なし';
  const rule = `<ul><li>同じ数字のカードを1〜4枚の組で出す。</li><li>場にカードがあるときは、<b>同じ枚数で、より強い数字</b>だけ出せる。強さは 3 が最弱、2 が最強。</li><li>パスすると、場が流れるまで戻れない。</li><li>このほかのルールは、シーズンを始めるときに1つずつ入れるか選べる（下の一覧）。</li><li>毎期、報酬は1位1,000、2位750、3位500、4位350 Cr。</li><li>報酬のあと、契約を1件だけ入札できる。最高額の人が取り、次の期から収益が入る。満期には返戻が戻る。</li><li>同じ額なら、総資産の少ない人が勝つ。</li><li>12期が終わったとき、総資産がいちばん多い人の勝ち。</li></ul><h3>選べるルール</h3><ul>${Object.values(R.local).map((v) => `<li><b>${v.name}</b>：${v.text}。</li>`).join('')}</ul><p class="dim">キー操作：左右でカード移動、Spaceで選択、Enterで出す、Pでパス</p>`;

  // 組の呼び名。「8」「ジョーカー」「♥5〜7」
  const setName = (cards) => { const s = K.shape(cards); return s.run ? `${K.SUITS[K.suitOf(cards[0])]}${K.RANKS[s.rank]}〜${K.RANKS[s.rank + cards.length - 1]}` : s.rank === K.JOKER ? 'ジョーカー' : K.RANKS[s.rank]; };
  const cutNames = { eight: '8切り！', ambulance: '救急車！', neck: 'ろくろ首！', storm: '砂嵐！', spade: 'スペ3返し！' };
  const faces = ['jibun', 'banto', 'shacho', 'madam'];
  // 直前の1手で起きたことを大きく出す。同じ手では一度だけ
  function call(){
    const log = G.card.log, n = log.map((l) => !!l.cards).lastIndexOf(true), l = log[n], id = l && `${G.seed}/${G.round}/${n}/${l.cards}/${l.bomb ?? (l.gave || l.dropped ? 'x' : '')}`, felt = app.querySelector('.felt');
    if(!l || !felt || called === id || n < log.length - 2) return;
    const words = [l.fall !== undefined && '都落ち！！', l.foul && '反則上がり！', l.omen && 'オーメン！！', l.revolution && '革命！！', l.bomb !== undefined && `${K.RANKS[l.bomb]}ボンバー！`, l.cut && (cutNames[l.by] || '8切り！'), l.back && '11バック！', l.gave && '7渡し！', l.dropped && '10捨て！', l.turned && '9リバース！', l.chain && '数しば！', l.lock && 'しばり！', l.skip && '5飛ばし！'].filter(Boolean);
    if(!words.length) return;
    called = id; document.querySelectorAll('.call').forEach((e) => e.remove());
    const p = document.createElement('p'), box = felt.getBoundingClientRect(); // 画面を作り直しても消えないよう、外に置く
    p.className = 'call'; p.textContent = words[0]; p.style.left = `${box.left + box.width / 2}px`; p.style.top = `${box.top + box.height / 2}px`;
    document.body.append(p); setTimeout(() => p.remove(), 1100);
  }

  // 7渡し・10捨て・Qボンバーで動いたカードの説明。ほかの人どうしのカードは枚数だけ
  function news(){
    const l = G.card.log.filter((x) => x.cards).pop(); if(!l) return '';
    const list = (cards) => cards.map((x) => K.isJoker(x) ? 'ジョーカー' : K.SUITS[K.suitOf(x)] + K.RANKS[K.rankOf(x)]).join(' ');
    if(l.gave) return `${nameOf(l.who)} → ${nameOf(l.gave.to)} ${l.who === 0 || l.gave.to === 0 ? list(l.gave.cards) : `${l.gave.count}枚`}`;
    if(l.dropped) return `${nameOf(l.who)} が ${list(l.dropped)} を捨てた`;
    if(l.bomb !== undefined) return `全員 ${K.RANKS[l.bomb]} を捨てた（${l.hit.map((n, i) => n ? `${nameOf(i)}${n}枚` : '').filter(Boolean).join(' ') || '誰も持っていない'}）`;
    return '';
  }

  /* ---------- 画面 ---------- */
  const views = {
    title(){
      const now = load(SAVE), old = load(OLD);
      return `<div class="title"><div>${Retro.image('narikin', 4)}<h1 class="logo">CARD &amp; CAPITAL</h1><p>～めざせ成金！ 札束まみれの12期～</p><p>大富豪で稼いで、契約に投資しろ</p></div>
        ${prefs.seasons ? `<p class="dim">${prefs.seasons}シーズン中 優勝${prefs.wins}回　最高資産 ${cr(prefs.best)}</p>` : ''}
        ${now.state === 'broken' ? `<div class="sheet"><p class="down">保存データが壊れていて、続きを読めません。</p>${old.state === 'ok' ? `<div class="row"><button type="button" data-do="restore">1つ前の保存（第${old.g.round}期）から続ける</button></div>` : '<p>1つ前の保存も見つかりませんでした。</p>'}</div>` : ''}
        <div class="row">${now.state === 'ok' ? `<button type="button" class="main" data-do="continue">続きから（第${now.g.round}期）</button><button type="button" data-do="setup">新しく始める</button>` : '<button type="button" class="main" data-do="setup">新しく始める</button>'}</div>
        <div class="row"><button type="button" data-do="rules">遊び方</button><button type="button" data-do="ranking">ランキング</button><button type="button" data-do="settings">設定</button><a class="link" href="../../game.html">ゲーセンへ</a></div>${warn()}</div>`;
    },
    ranking: () => '<div data-slot></div><div class="dock row end"><button type="button" class="main" data-do="title">戻る</button></div>',
    setup: () => `<div class="title"><form class="sheet" id="setup" style="text-align:left;width:min(100%,480px);display:grid;gap:10px"><h2>新しいシーズン</h2>
      <fieldset style="border:0;padding:0;margin:0"><legend class="dim">CPUの強さ</legend>
      <label class="choice"><input type="radio" name="level" value="easy" /><span>やさしい<br /><small class="dim">弱い順に出し、たまにパスする。ランキングには載らない</small></span></label>
      <label class="choice"><input type="radio" name="level" value="normal" checked /><span>ふつう<br /><small class="dim">出たカードを覚え、強いカードを温存する</small></span></label></fieldset>
      <fieldset class="rules"><legend class="dim">ルール <b id="ruleCount"></b></legend>
      <div class="row"><button type="button" data-do="preset" data-v="default">デフォルト</button><button type="button" data-do="preset" data-v="all">ぜんぶON</button><button type="button" data-do="preset" data-v="none">ぜんぶOFF</button></div>
      ${[...new Set(Object.values(R.local).map((v) => v.group))].map((g) => `<h3>${g}</h3>${Object.entries(R.local).filter(([, v]) => v.group === g).map(([k, v]) => `<label class="choice"><input type="checkbox" name="local" value="${k}" ${prefs.local[k] ? 'checked' : ''} /><span>${v.name}<br /><small class="dim">${v.text}</small></span></label>`).join('')}`).join('')}</fieldset>
      <label>シード（同じ数字なら同じ配り方。空でもよい。決めるとランキングには載りません）<br /><input type="text" name="seed" inputmode="numeric" pattern="[0-9]{0,9}" maxlength="9" title="数字9桁まで" /></label>
      ${load(SAVE).state === 'ok' ? '<p class="down">始めると、保存中の続きは消えます。</p>' : ''}
      <div class="row end startbar"><button type="button" data-do="title">戻る</button><button class="main">開始</button></div></form></div>`,
    ROUND_START(){
      const mine = G.report.filter((r) => r.who === 0), rest = [1, 2, 3].map((i) => [i, G.report.filter((r) => r.who === i).reduce((s, r) => s + r.income + r.back, 0)]);
      return `${bar()}<div class="sheet"><h2>第${G.round}期　景気は「${R.economies[G.economy]}」</h2>${G.round === 1 ? '<p>まずは大富豪。順位に応じた報酬が、投資の元手になります。</p>' : `<p class="dim">前期の予報は「${R.forecasts[G.forecast].name}」でした。</p>`}</div>
        ${G.round > 1 ? `<div class="sheet"><h3>あなたの契約</h3>${mine.length ? `<div class="scroll"><table><tr><th>契約</th><th>収益</th><th>満期返戻</th><th>残り</th></tr>${mine.map((r) => `<tr><td>${R.contracts[r.def].name}</td><td>${signed(r.income)}</td><td>${r.back ? signed(r.back) : '—'}</td><td>${r.left ? `${r.left}期` : `満期（通算 ${signed(r.profit)}）`}</td></tr>`).join('')}</table></div>` : '<p>なし</p>'}<p class="dim">CPUの受け取り　${rest.map(([i, v]) => `${nameOf(i)} ${cr(v)}`).join('　')}</p></div>` : ''}${go('カードを配る')}`;
    },
    CARD_TRADE(){
      const t = G.trade.find((e) => e.winner === 0 || e.loser === 0), other = G.trade.find((e) => e !== t), won = t.winner === 0, hand = me().hand, cpu = nameOf(won ? t.loser : t.winner);
      const show = (list) => `<div class="cards gift">${list.map((x) => `<div class="card${red(x)}">${face(x)}</div>`).join('')}</div>`;
      const why = won ? K.refuseGift(G, 0, picked) : null;
      return `${bar()}<div class="sheet"><h2>カード交換　あなたは前の期${me().rank}位</h2>
        ${won ? `<p>${cpu}（${G.players[t.loser].rank}位）から、強いカードを巻き上げた！</p>${show(t.gift)}`
    : `<p>${cpu}（${G.players[t.winner].rank}位）に、強いカードを取られた…</p>${show(t.gift)}<p>お返しに来たのは…</p>${show(t.back)}`}
        <p class="dim">${nameOf(other.loser)} と ${nameOf(other.winner)} も${other.count}枚ずつ交換しました。</p></div>
        ${won ? `<div class="dock"><div class="cards hand" role="group" aria-label="手札">${hand.map((x, i) => `<button type="button" class="card${red(x)}${t.gift.includes(x) ? ' got' : ''}" data-card="${x}" aria-pressed="${picked.includes(x)}" aria-label="${label(x)}${t.gift.includes(x) ? '（もらった）' : ''}" tabindex="${i === Math.min(cursor, hand.length - 1) ? 0 : -1}">${face(x)}</button>`).join('')}</div>
          <div class="row controls"><p class="reason" role="status"><b>お返しに、好きなカードを${t.count}枚渡す</b><br /><span class="dim">${picked.length} / ${t.count}枚を選択</span></p><button type="button" data-do="clear" ${picked.length ? '' : 'disabled'}>選択解除</button><button type="button" class="main" data-do="give" ${why ? 'disabled' : ''}>渡す</button></div></div>` : go('勝負開始')}`;
    },
    CARD_PLAY(){
      const c = G.card, hand = me().hand, mine = c.turn === 0, ask = mine && c.ask, legal = K.usable(G, 0), upside = K.flipped(c);
      const since = c.log.map((l) => l.clear).lastIndexOf(true), now = c.log.slice(since + 1), flowed = !now.length && since >= 0;
      const did = (i) => { if((c.sunk || []).includes(i) || c.fallen === i) return `<b class="down">${4 - Math.max(0, (c.sunk || []).indexOf(i))}位 ${c.fallen === i ? '都落ち' : '反則'}</b>`; if(c.finished.includes(i)) return `<b class="up">${c.finished.indexOf(i) + 1}位 上がり</b>`; const l = now.filter((x) => x.who === i).pop(); return !l ? (c.turn === i ? '考え中' : '') : l.pass ? 'パス' : K.shape(l.cards).run ? setName(l.cards) : `${setName(l.cards)} を${l.cards.length}枚`; };
      const why = !mine ? '' : ask ? K.refuseChoice(G, 0, ask.kind === 'bomb' ? null : picked) : picked.length ? K.whyNot(G, 0, picked) : c.trick && !legal.size ? '出せるカードがありません。パスしてください' : 'カードを選んでください';
      const state = c.fallen === 0 ? '都落ち… あなたは4位。残りの勝負を待っています' : (c.sunk || []).includes(0) ? '反則上がり… 残りの勝負を待っています' : c.finished.includes(0) ? `あなたは${c.finished.indexOf(0) + 1}位で上がり。残りの勝負を待っています` : ask ? { give: `7渡し！ 次の人に${ask.count}枚渡す`, drop: `10捨て！ ${ask.count}枚捨てる`, bomb: 'Qボンバー！ 全員が捨てる数字は？' }[ask.kind] : mine ? 'あなたの番' : `${nameOf(c.turn)} の番`, tip = news();
      return `${bar()}<div class="seats">${[1, 2, 3].map((i) => `<div class="seat${c.turn === i ? ' turn' : ''}">${Retro.image(faces[i], 2, 'face')}<div>${nameOf(i)} <small class="dim style">${styles[G.players[i].style]}</small></div><div class="left">残り <b>${G.players[i].hand.length}</b>枚</div><div>${did(i)}</div></div>`).join('')}</div>
        <div class="felt${upside ? ' upside' : ''}"><div>${upside ? '強さ 2 ＜ A ＜ … ＜ 4 ＜ 3（逆！）' : '強さ 3 ＜ … ＜ K ＜ A ＜ 2'}</div>
          ${c.revolution || c.back || c.lock || c.chain || c.dir === -1 || c.omen ? `<div class="flags">${c.revolution ? '<span>革命中</span>' : ''}${c.back ? '<span>11バック中</span>' : ''}${c.lock ? `<span>${[...c.lock].map((x) => K.SUITS[x]).join('')}しばり</span>` : ''}${c.chain ? '<span>数しば</span>' : ''}${c.dir === -1 ? '<span>逆回り</span>' : ''}${c.omen ? '<span>オーメン</span>' : ''}</div>` : ''}
          ${c.trick ? `<div class="cards">${c.trick.map((x) => `<div class="card${red(x)}">${face(x)}</div>`).join('')}</div><div>${nameOf(c.last)} が出した</div>` : `<p>${flowed ? '場が流れた。' : ''}${mine ? '場は空。好きな組を出せる' : `場は空。${nameOf(c.turn)} から`}</p>`}${tip ? `<div class="news">${tip}</div>` : ''}</div>
        ${hint('card', '手札をなくせば勝ち。場と<b>同じ枚数で強い数字</b>を選んで「出す」。出せないとき、温存したいときは「パス」。')}
        <div class="dock"><div class="cards hand" role="group" aria-label="手札">${hand.map((x, i) => `<button type="button" class="card${red(x)}${mine && !ask && !legal.has(x) ? ' weak' : ''}" data-card="${x}" aria-pressed="${picked.includes(x)}" aria-label="${label(x)}" tabindex="${i === Math.min(cursor, hand.length - 1) ? 0 : -1}">${face(x)}</button>`).join('')}</div>
          <div class="row controls"><p class="reason" role="status"><b>${state}</b><br /><span class="dim">${ask && ask.kind !== 'bomb' ? `${picked.length} / ${ask.count}枚を選択` : why || (mine ? `${setName(picked)} を${picked.length}枚出します` : '')}</span></p>
          ${ask && ask.kind === 'bomb' ? `<div class="nums">${K.RANKS.map((r, i) => `<button type="button" data-do="bomb" data-v="${i}">${r}</button>`).join('')}</div></div></div>` : ask ? `<button type="button" data-do="clear" ${picked.length ? '' : 'disabled'}>選択解除</button><button type="button" class="main" data-do="choose" ${why ? 'disabled' : ''}>${ask.kind === 'give' ? '渡す' : '捨てる'}</button></div></div>` : `          <button type="button" data-do="clear" ${picked.length ? '' : 'disabled'}>選択解除</button><button type="button" data-do="pass" ${mine && c.trick ? '' : 'disabled'}>パス</button><button type="button" class="main" data-do="play" ${mine && picked.length && !why ? '' : 'disabled'}>出す</button></div></div>`}`;
    },
    CARD_RESULT: () => `${bar()}<div class="sheet"><h2>第${G.round}期の大富豪　あなたは${me().rank}位</h2><div class="scroll"><table><tr><th>順位</th><th>報酬</th><th>現金</th><th>総資産</th></tr>${G.card.finished.map((who, i) => `<tr class="${who ? '' : 'me'}"><td>${i + 1}位 ${nameOf(who)}${G.card.fallen === who ? '<br /><small class="down">都落ち</small>' : (G.card.fouls || []).includes(who) ? '<br /><small class="down">反則上がり</small>' : ''}</td><td>${signed(R.rewards[i])}</td><td>${cr(G.players[who].cash)}</td><td>${cr(K.assets(G.players[who]))}</td></tr>`).join('')}</table></div></div>${go(G.round === R.rounds ? '決算へ' : G.round === R.rounds - 1 ? '最後の期へ' : '市場へ')}`,
    MARKET_SELECT(){
      const f = R.forecasts[G.forecast], p = me(), full = p.contracts.length >= R.slots;
      if(bid && !G.offers.includes(bid.def)) bid = null;
      const c = bid && R.contracts[bid.def], o = bid && K.outlook(bid.def, G.forecast, bid.bid);
      return `${bar()}${hint('market', '契約は1期に1件だけ入札できる。取れれば次の期から収益が入り、満期に返戻が戻る。人気の契約は少し上乗せすると取りやすい。')}
        <div class="sheet"><h2>市場　次期の予報は「${f.name}」</h2><p>好況 ${f.odds.boom}%　平常 ${f.odds.normal}%　不況 ${f.odds.slump}%</p><p class="dim">残り${R.rounds - G.round}期　保有 ${p.contracts.length} / ${R.slots}件：${holdings(p)}</p>
          <details><summary>ほかの人の状況</summary><div class="scroll"><table><tr><th></th><th>現金</th><th>総資産</th><th>契約</th></tr>${[1, 2, 3].map((i) => `<tr><td>${nameOf(i)}</td><td>${cr(G.players[i].cash)}</td><td>${cr(K.assets(G.players[i]))}</td><td>${holdings(G.players[i])}</td></tr>`).join('')}</table></div></details></div>
        <form id="market" class="offers">${G.offers.map((d) => { const x = R.contracts[d], e = K.outlook(d, G.forecast, x.price), poor = p.cash < x.price, last = G.rivals[d]; return `<label class="offer"><input type="radio" name="def" value="${d}" ${bid && bid.def === d ? 'checked' : ''} ${full || poor ? 'disabled' : ''} /><b>${x.name}</b><br /><small class="dim">${x.role}</small>
          <dl><dt>価格</dt><dd>${cr(x.price)}</dd><dt>期間</dt><dd>${x.term}期</dd><dt>毎期の収益</dt><dd>好${K.yieldOf(d, 'boom')} 平${x.yield} 不${K.yieldOf(d, 'slump')}</dd><dt>満期返戻</dt><dd>${cr(x.back)}</dd><dt>予想利益</dt><dd>${signed(Math.round(e.profit))}</dd><dt>前回</dt><dd>${!last ? '初めて' : last.count ? `${last.count}人 最高＋${last.top}` : '入札なし'}</dd></dl>${poor ? '<small class="down">現金が足りません</small>' : ''}</label>`; }).join('')}</form>
        <div class="dock"><div class="sheet">${full ? '<p>契約は3件までです。今期は見送ります。</p>' : bid ? `<div class="row"><label>${c.name}の入札額 <select id="bid">${Array.from({ length: (K.maxBid(bid.def) - c.price) / R.step + 1 }, (_, i) => c.price + i * R.step).map((v) => `<option value="${v}" ${v === bid.bid ? 'selected' : ''} ${v > p.cash ? 'disabled' : ''}>${cr(v)}${v === c.price ? '（最低）' : `（＋${v - c.price}）`}</option>`).join('')}</select></label></div>
          <p>最大の支払い ${cr(bid.bid)}　入札後の現金 <b>${cr(p.cash - bid.bid)}</b>　満期は第${G.round + c.term}期</p><p>予想利益 ${signed(Math.round(o.profit))}　<span class="dim">ずっと好況 ${signed(o.best)}　ずっと不況 ${signed(o.worst)}</span></p>` : '<p>契約を選ぶと、入札額と見込みが出ます。予想は保証ではありません。</p>'}
          ${notice ? `<p class="down" role="alert">${notice}</p>` : ''}<div class="row end"><button type="button" data-do="skip" class="${full ? 'main' : ''}">見送り</button>${full ? '' : `<button type="button" class="main" data-do="bid" ${bid ? '' : 'disabled'}>入札確定</button>`}</div></div></div>`;
    },
    MARKET_RESULT(){
      const won = G.result.find((r) => r.winner === 0), mine = G.orders[0];
      return `${bar()}<div class="sheet"><h2>入札結果　${won ? `${R.contracts[won.def].name}を落札` : mine ? '落札できず。支払いはなし' : '今期は見送り'}</h2><div class="scroll"><table><tr><th>契約</th><th>入札</th><th>落札</th></tr>${G.result.map((r) => `<tr class="${r.winner === 0 ? 'me' : ''}"><td>${R.contracts[r.def].name}</td><td>${r.bids.length ? r.bids.map((b) => `${nameOf(b.who)} ${b.bid.toLocaleString('en-US')}`).join('<br />') : 'なし'}</td><td>${r.winner === null ? '—' : `${nameOf(r.winner)}<br /><small class="dim note">上乗せ ${Math.max(...r.bids.map((b) => b.bid)) - R.contracts[r.def].price}${r.tie === 'assets' ? '・同額で資産が少ない方' : r.tie ? '・抽選' : ''}</small>`}</td></tr>`).join('')}</table></div></div>
        <div class="sheet"><div class="scroll"><table><tr><th></th><th>現金</th><th>総資産</th></tr>${G.players.map((p, i) => `<tr class="${i ? '' : 'me'}"><td>${p.name}</td><td>${G.before[i].cash.toLocaleString('en-US')} → ${cr(p.cash)}</td><td>${cr(K.assets(p))}</td></tr>`).join('')}</table></div></div>${go('次の期へ')}`;
    },
    FINAL(){
      const list = K.standings(G), my = list.find((e) => e.who === 0), t = me().totals, num = (n) => n.toLocaleString('en-US');
      const deals = [...new Set(G.ledger.filter((l) => l.player === 0 && l.contract).map((l) => l.contract))].map((id) => { const l = G.ledger.filter((x) => x.contract === id && x.player === 0), b = l.find((x) => x.type === 'bid'); return { def: G.names[id], round: b.round, paid: -b.amount, profit: l.reduce((s, x) => s + x.amount, 0) }; });
      return `<div class="sheet"><h2>決算　${my.place === 1 ? 'あなたの優勝！' : `あなたは${my.place}位`}</h2><div class="win">${Retro.image(my.place === 1 ? 'narikin' : 'jibun', 2)}<p>${['あんたが成金！ 札束風呂へどうぞ', '惜しい！ 小金持ち止まり', 'まあまあの懐ぐあい', 'すってんてん…'][my.place - 1]}</p></div><div class="scroll"><table><tr><th>順位</th><th>総資産</th><th>カード1位</th><th>カード報酬</th><th>契約の損益</th></tr>${list.map((e) => { const p = G.players[e.who]; return `<tr class="${e.who ? '' : 'me'}"><td>${e.place}位 ${p.name}</td><td>${cr(e.assets)}</td><td>${p.firsts}回</td><td>${num(p.totals.reward)}</td><td>${signed(p.totals.yield + p.totals.back + p.totals.bid)}</td></tr>`; }).join('')}</table></div></div>
        ${G.ranked ? '<div data-slot></div>' : ''}<div class="sheet"><h3>あなたの内訳</h3><p>元手 ${num(R.cash)} ＋ カード ${num(t.reward)} ＋ 収益 ${num(t.yield)} ＋ 返戻 ${num(t.back)} − 入札 ${num(-t.bid)} ＝ <b>${cr(me().cash)}</b></p>
          ${deals.length ? `<div class="scroll"><table><tr><th>契約</th><th>買った期</th><th>支払い</th><th>損益</th></tr>${deals.map((d) => `<tr><td>${R.contracts[d.def].name}</td><td>第${d.round}期</td><td>${num(d.paid)}</td><td>${signed(d.profit)}</td></tr>`).join('')}</table></div>` : '<p>契約はありませんでした。</p>'}</div>
        <div class="sheet"><h3>総資産の移り変わり</h3><div class="scroll"><table><tr><th>期</th>${me().history.map((_, i) => `<th>${i + 1}</th>`).join('')}</tr>${G.players.map((p, i) => `<tr class="${i ? '' : 'me'}"><td>${p.name}</td>${p.history.map((v) => `<td>${num(v)}</td>`).join('')}</tr>`).join('')}</table></div>
          <h3>カードの順位</h3><div class="scroll"><table>${G.players.map((p, i) => `<tr class="${i ? '' : 'me'}"><td>${p.name}</td>${p.ranks.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</table></div><p class="dim">シード ${G.seed}</p></div>
        <div class="dock row end"><button type="button" data-do="log">記録を書き出す</button><button type="button" data-do="title">タイトルへ</button><button type="button" class="main" data-do="setup">もう一度</button></div>`;
    }
  };
  function render(){
    document.documentElement.classList.toggle('large', prefs.large);
    const key = screen === 'game' ? G.phase : screen, same = app.dataset.view === key, scroll = app.querySelector('.hand')?.scrollLeft;
    const at = same && document.activeElement && document.activeElement !== document.body ? (document.activeElement.dataset.do ? `[data-do=${document.activeElement.dataset.do}]` : document.activeElement.id ? `#${document.activeElement.id}` : document.activeElement.name === 'def' ? `[value=${document.activeElement.value}]` : null) : null;
    ranking.hidden = true; document.body.append(ranking); // 名前の入力と順位表は作り直さず、必要な画面へ移す
    app.innerHTML = views[key]() + (screen === 'game' ? warn() : ''); app.dataset.view = key;
    const slot = app.querySelector('[data-slot]'); if(slot){ slot.append(ranking); ranking.hidden = false; }
    if(!same) scrollTo(0, 0);
    if(key === 'CARD_PLAY') call();
    count();
    const hand = app.querySelector('.hand'); if(hand && same) hand.scrollLeft = scroll;
    const target = app.querySelector('.hand') ? (keyboard && app.querySelector('.card[tabindex="0"]')) : (at && app.querySelector(at)) || app.querySelector('.main:not(:disabled)') || app.querySelector('input:not(:disabled)');
    if(target) target.focus({ preventScroll: same && !app.querySelector('.hand') });
  }

  /* ---------- 操作 ---------- */
  const tell = (type, detail) => document.dispatchEvent(new CustomEvent(type, { detail })); // 歴代トップ10（../ranking.js）へ
  function start(level, seed, local = prefs.local){
    G = K.newGame(seed ?? Math.floor(Math.random() * 1e9), level, undefined, true, local); G.names = {}; G.ranked = seed === null && level === 'normal'; tell('gamestart'); screen = 'game'; picked = []; bid = null; act();
  }
  function toggle(id){
    const ask = G.phase === 'CARD_PLAY' && G.card.turn === 0 && G.card.ask;
    if(G.phase === 'CARD_TRADE' || ask){ if(ask && ask.kind === 'bomb') return; // 交換は数字に関係なく、決まった枚数まで。多く選んだら古い方から外す
      picked = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-(ask || G.trade.find((t) => t.winner === 0)).count); cursor = me().hand.indexOf(id); return;
    }
    const c = G.card, hand = me().hand, joker = K.isJoker, same = hand.filter((x) => K.rankOf(x) === K.rankOf(id) && (!c.lock || c.lock.includes(String(K.suitOf(x)))));
    const real = picked.filter((x) => !joker(x)), size = c.trick ? c.trick.length : 0, onRun = c.trick && K.shape(c.trick).run;
    if(picked.includes(id)) picked = picked.filter((x) => x !== id);
    else if(picked.length && (joker(id) || !real.length || K.rankOf(real[0]) === K.rankOf(id))) picked = [...picked, id];
    else if(G.local && G.local.run && real.length === picked.length && picked.length && !(size && !onRun) && picked.every((x) => K.suitOf(x) === K.suitOf(id))) picked = [...picked, id].sort((a, b) => a - b); // 階段を1枚ずつ選ぶ
    else if(onRun) picked = K.setsFor(G, 0).find((set) => set.includes(id)) || [id];
    else picked = size && same.length >= size ? [id, ...same.filter((x) => x !== id)].slice(0, size) : [id]; // 場と同じ枚数をまとめて選ぶ
    cursor = hand.indexOf(id);
  }
  function openDialog(html){ clearTimeout(timer); dialog.innerHTML = html; if(!dialog.open) dialog.showModal(); }
  dialog.addEventListener('close', schedule);
  function after(n){ voice(n); picked = []; cursor = 0; if(G.phase === 'CARD_RESULT') audio.sound(me().rank <= 2 ? 'good' : 'bad'); act(); }
  const count = () => { const e = document.getElementById('ruleCount'); if(e) e.textContent = `${app.querySelectorAll('[name=local]:checked').length}個ON`; };
  const actions = {
    title(){ clearTimeout(timer); screen = 'title'; dialog.close(); render(); }, setup(){ screen = 'setup'; render(); },
    ranking(){ screen = 'ranking'; render(); tell('rankingopen'); },
    continue(){ tell('gamestart'); G = load(SAVE).g; screen = 'game'; picked = []; bid = null; render(); schedule(); if(G.phase === 'FINAL' && G.ranked) tell('rankingopen'); },
    restore(){ G = load(OLD).g; screen = 'game'; picked = []; bid = null; act(); },
    next(){
      if(!K.proceed(G)) return;
      picked = []; cursor = 0; bid = null; notice = '';
      if(G.phase === 'FINAL' && !G.counted){ G.counted = true; prefs.seasons++; if(K.standings(G).some((e) => e.who === 0 && e.place === 1)) prefs.wins++; prefs.best = Math.max(prefs.best, me().cash); savePrefs(); if(G.ranked) tell('gameover', { score: me().cash }); }
      if(G.phase === 'CARD_PLAY' && G.card.turn === 0) audio.sound('turn');
      if(G.phase === 'CARD_TRADE') audio.sound(me().rank <= 2 ? 'good' : 'bad');
      act();
    },
    choose(){ const n = G.card.log.length; if(K.choose(G, 0, picked)) return; after(n); },
    bomb(b){ const n = G.card.log.length; if(K.choose(G, 0, Number(b.dataset.v))) return; after(n); },
    preset(b){ const v = b.dataset.v; app.querySelectorAll('[name=local]').forEach((e) => { e.checked = v === 'all' || (v === 'default' && R.local[e.value].on); }); count(); },
    give(){ if(!K.giveBack(G, 0, picked)) actions.next(); },
    clear(){ picked = []; render(); },
    play(){ const n = G.card.log.length; if(K.play(G, 0, picked)) return; after(n); },
    pass(){ if(K.pass(G, 0)) return; picked = []; act(); },
    bid(){ send(bid); }, skip(){ send(null); },
    hint(b){ prefs.hints[b.dataset.v] = false; savePrefs(); render(); },
    close(){ dialog.close(); },
    menu(){ openDialog('<div><h2>メニュー</h2><p class="dim">ここまでは自動で保存されています。</p><button type="button" class="main" data-do="close">ゲームに戻る</button><button type="button" data-do="rules">遊び方</button><button type="button" data-do="settings">設定</button><button type="button" data-do="title">タイトルへ</button></div>'); },
    rules(){ openDialog(`<div><h2>遊び方</h2>${rule}<div class="row end"><button type="button" class="main" data-do="close">閉じる</button></div></div>`); },
    settings(){
      openDialog(`<div><h2>設定</h2><label class="set">音量<input type="range" min="0" max="1" step="0.1" data-set="volume" value="${prefs.volume}" /></label>
        <label class="set">CPUの速さ<select data-set="speed">${[[600, 'ゆっくり'], [250, 'ふつう'], [125, '2倍'], [0, 'すぐ終わる']].map(([v, t]) => `<option value="${v}" ${v === prefs.speed ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="set">文字を大きくする<input type="checkbox" data-set="large" style="width:24px;height:24px" ${prefs.large ? 'checked' : ''} /></label>
        <label class="set">説明をもう一度出す<input type="checkbox" data-set="hints" style="width:24px;height:24px" ${prefs.hints.card && prefs.hints.market ? 'checked' : ''} /></label><div class="row end"><button type="button" class="main" data-do="close">閉じる</button></div></div>`);
    },
    log(){
      const file = new Blob([JSON.stringify({ rules: R.version, seed: G.seed, difficulty: G.difficulty, result: K.standings(G).map((e) => ({ name: nameOf(e.who), place: e.place, assets: e.assets })), players: G.players.map((p) => ({ name: p.name, ranks: p.ranks, assets: p.history, totals: p.totals })), ledger: G.ledger }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = `card-capital-${G.seed}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  };
  function send(order){
    const why = K.submit(G, 0, order); notice = why || ''; if(why) return render();
    for(const p of G.players) for(const c of p.contracts) G.names[c.id] = c.def; // 決算で使う契約の名前
    if(G.result.some((r) => r.winner === 0)) audio.sound('good'); bid = null; act();
  }
  addEventListener('click', (e) => {
    const card = e.target.closest('[data-card]'), b = e.target.closest('[data-do]'); audio.unlock();
    if(card && screen === 'game' && app.querySelector('.hand')){ if(e.detail) keyboard = false; toggle(Number(card.dataset.card)); render(); }
    else if(b && !b.disabled) actions[b.dataset.do](b);
  });
  app.addEventListener('submit', (e) => {
    e.preventDefault(); if(e.target.id !== 'setup') return;
    const f = new FormData(e.target); audio.unlock(); for(const k of Object.keys(R.local)) prefs.local[k] = f.getAll('local').includes(k); savePrefs(); start(f.get('level'), f.get('seed') === '' ? null : Number(f.get('seed')));
  });
  app.addEventListener('change', (e) => {
    if(e.target.name === 'local') return count();
    if(e.target.name === 'def') bid = { def: e.target.value, bid: R.contracts[e.target.value].price };
    else if(e.target.id === 'bid') bid.bid = Number(e.target.value); else return;
    notice = ''; render();
  });
  dialog.addEventListener('change', (e) => {
    const k = e.target.dataset.set; if(!k) return;
    if(k === 'hints') prefs.hints = { card: e.target.checked, market: e.target.checked };
    else prefs[k] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
    savePrefs(); audio.unlock(); if(k === 'volume') audio.sound('turn'); render();
  });
  document.addEventListener('keydown', (e) => {
    if(dialog.open || screen !== 'game' || !app.querySelector('.hand') || e.target.closest('select')) return;
    const hand = me().hand, onCard = !e.target.closest('button') || e.target.closest('[data-card]');
    if(['ArrowLeft', 'ArrowRight'].includes(e.key) && hand.length){ e.preventDefault(); if(keyboard) cursor = Math.max(0, Math.min(hand.length - 1, cursor + (e.key === 'ArrowLeft' ? -1 : 1))); keyboard = true; render(); }
    else if(e.repeat){ if(['Enter', ' '].includes(e.key)) e.preventDefault(); }
    else if(e.key === 'Enter' && onCard){ e.preventDefault(); if(G.phase === 'CARD_TRADE') actions.give(); else if(G.card.ask) actions.choose(); else if(G.card.turn === 0 && picked.length) actions.play(); }
    else if(e.key === ' ' && onCard && hand.length){ e.preventDefault(); keyboard = true; toggle(hand[Math.min(cursor, hand.length - 1)]); render(); }
    else if(e.key.toLowerCase() === 'p' && G.phase === 'CARD_PLAY' && G.card.turn === 0) actions.pass();
  });
  document.addEventListener('visibilitychange', schedule);

  if(DEBUG) window.CAPITAL = { get G(){ return G; }, get screen(){ return screen; }, prefs };
  render();
})();
