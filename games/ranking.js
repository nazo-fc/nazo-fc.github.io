/* 歴代トップ10。どのゲームでも使える。
   表示: <div data-ranking="ゲーム名"></div> を置く。単位は data-unit（なければ「点」）。
         data-lazy を付けると、rankingopen が届くまで通信しない。閉じた <details> の中は、開いたときに読む。
   登録: ゲーム側が gamestart / gameover（detail.score）を document に送り、
         ページに #entry フォーム（または <div data-entry></div>）があれば、トップ10に入ったときだけ開く。 */
(() => {
  const TOP = 10;
  const projectId = window.NAZO_CONFIG && window.NAZO_CONFIG.projectId;
  const boxes = [...document.querySelectorAll('[data-ranking]')];
  if(!projectId || !boxes.length) return;
  const slot = document.querySelector('[data-entry]');
  if(slot) slot.innerHTML = `<p id="entryMessage" class="entryMessage" role="status"></p>
    <form id="entry" class="entry" hidden><label for="player">名前</label><input id="player" name="player" maxlength="12" placeholder="名無し" autocomplete="off" /><button type="submit">登録</button></form>`;
  const root = `projects/${projectId}/databases/(default)/documents`;
  const api = `https://firestore.googleapis.com/v1/${root}`;

  async function post(path, body){
    const res = await fetch(api + path, { method: 'POST', body: JSON.stringify(body) });
    if(!res.ok) throw new Error(`Firestore ${res.status}`);
    return res.json();
  }

  async function load(game){
    const rows = await post(`/games/${game}:runQuery`, { structuredQuery: {
      from: [{ collectionId: 'scores' }],
      orderBy: [{ field: { fieldPath: 'score' }, direction: 'DESCENDING' }],
      limit: TOP
    }});
    return rows.filter((r) => r.document).map(({ document: d }) => ({
      name: d.fields.name.stringValue,
      score: Number(d.fields.score.integerValue),
      date: new Date(d.fields.createdAt.timestampValue)
    })).sort((a, b) => b.score - a.score || a.date - b.date);
  }

  const add = (game, name, score) => post(':commit', { writes: [{
    update: { name: `${root}/games/${game}/scores/${crypto.randomUUID()}`, fields: {
      name: { stringValue: name }, score: { integerValue: String(score) }
    }},
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: false }
  }]});

  const day = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' });
  function render(box, list){
    if(!list.length){ box.textContent = 'まだ記録がない。今なら誰でも1位。'; return; }
    const table = document.createElement('table');
    table.className = 'ranking';
    list.forEach((r, i) => {
      const row = table.insertRow();
      [`${i + 1}位`, r.name, `${r.score.toLocaleString('en-US')}${box.dataset.unit || '点'}`, day.format(r.date)].forEach((t) => { row.insertCell().textContent = t; });
    });
    box.replaceChildren(table);
  }

  // 同じゲームの表は、1回の読み込みでまとめて書き換える
  async function refresh(game){
    const same = boxes.filter((b) => b.dataset.ranking === game);
    try{
      const list = await load(game);
      same.forEach((b) => render(b, list));
      return list;
    }catch(err){
      console.error(err);
      same.forEach((b) => { b.textContent = navigator.onLine ? 'ランキングは準備中です。' : '通信できないので、ランキングを出せません。'; });
      return null;
    }
  }
  for(const box of boxes){
    const fold = box.closest('details'), game = box.dataset.ranking;
    if(fold && !fold.open) fold.addEventListener('toggle', () => refresh(game), { once: true });
    else if(!('lazy' in box.dataset)) refresh(game);
  }
  document.addEventListener('rankingopen', () => refresh(boxes[0].dataset.ranking));

  /* ---------- 登録 ---------- */
  const form = document.getElementById('entry');
  if(!form) return;
  const { ranking: game, unit = '点' } = boxes[0].dataset;
  const message = document.getElementById('entryMessage');
  const button = form.querySelector('button');
  const NAME = 'nazoRankingName';
  let score = 0, play = 0;
  try{ form.player.value = localStorage.getItem(NAME) || ''; }catch{ /* 名前を覚えられないだけ */ }

  document.addEventListener('gamestart', () => { play++; form.hidden = true; message.textContent = ''; });
  document.addEventListener('gameover', async (e) => {
    const mine = play;
    const list = await refresh(game);
    if(!list || mine !== play || e.detail.score < 1) return;
    const rank = list.filter((r) => r.score >= e.detail.score).length + 1;
    if(rank > TOP) return;
    score = e.detail.score;
    const shown = `${score.toLocaleString('en-US')}${unit}`;
    message.textContent = rank === 1 ? `★新記録★ ${shown}で歴代1位！！` : `ランクイン！ ${shown}で歴代${rank}位`;
    form.hidden = false;
    if(form.closest('.overlay')) form.scrollIntoView({ block: 'nearest' }); // 低い画面で見落とさないように
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.player.value.trim() || '名無し';
    const mine = play;
    button.disabled = true;
    try{
      await add(game, name, score);
      try{ localStorage.setItem(NAME, name); }catch{ /* 同上 */ }
      if(mine === play){ form.hidden = true; message.textContent = '登録しました！'; }
      form.player.blur();
      await refresh(game);
    }catch(err){
      console.error(err);
      message.textContent = '登録できませんでした。もう一度押してください。';
    }
    button.disabled = false;
  });
})();
