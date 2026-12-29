/* 歴代トップ10。どのゲームでも使える。
   表示: <div data-ranking="ゲーム名"></div> を置く。
   登録: ゲーム側が gamestart / gameover（detail.score）を document に送り、
         ページに #entry フォームがあれば、トップ10に入ったときだけ開く。 */
(() => {
  const TOP = 10;
  const projectId = window.NAZO_CONFIG && window.NAZO_CONFIG.projectId;
  const boxes = [...document.querySelectorAll('[data-ranking]')];
  if(!projectId || !boxes.length) return;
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
      [`${i + 1}位`, r.name, `${r.score}点`, day.format(r.date)].forEach((t) => { row.insertCell().textContent = t; });
    });
    box.replaceChildren(table);
  }

  async function refresh(box){
    try{
      const list = await load(box.dataset.ranking);
      render(box, list);
      return list;
    }catch(err){
      console.error(err);
      box.textContent = 'ランキングは準備中です。';
      return null;
    }
  }
  boxes.forEach(refresh);

  /* ---------- 登録 ---------- */
  const form = document.getElementById('entry');
  if(!form) return;
  const box = boxes[0];
  const message = document.getElementById('entryMessage');
  const button = form.querySelector('button');
  const NAME = 'nazoRankingName';
  let score = 0, play = 0;
  try{ form.player.value = localStorage.getItem(NAME) || ''; }catch{ /* 名前を覚えられないだけ */ }

  document.addEventListener('gamestart', () => { play++; form.hidden = true; message.textContent = ''; });
  document.addEventListener('gameover', async (e) => {
    const mine = play;
    const list = await refresh(box);
    if(!list || mine !== play || e.detail.score < 1) return;
    const rank = list.filter((r) => r.score >= e.detail.score).length + 1;
    if(rank > TOP) return;
    score = e.detail.score;
    message.textContent = rank === 1 ? `★新記録★ ${score}点で歴代1位！！` : `ランクイン！ ${score}点で歴代${rank}位`;
    form.hidden = false;
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.player.value.trim() || '名無し';
    const mine = play;
    button.disabled = true;
    try{
      await add(box.dataset.ranking, name, score);
      try{ localStorage.setItem(NAME, name); }catch{ /* 同上 */ }
      if(mine === play){ form.hidden = true; message.textContent = '登録しました！'; }
      form.player.blur();
      await refresh(box);
    }catch(err){
      console.error(err);
      message.textContent = '登録できませんでした。もう一度押してください。';
    }
    button.disabled = false;
  });
})();
