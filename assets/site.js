/* NAZO.FC: キリ番カウンターと掲示板。
   config.js の projectId があれば Firestore（REST API）に保存し、
   空なら保存しない「風」の動きをする。 */
(function(){
  const $ = (id) => document.getElementById(id);
  const pad = (n, len) => String(n).padStart(len, '0');
  const projectId = window.NAZO_CONFIG && window.NAZO_CONFIG.projectId;
  const docs = `projects/${projectId}/databases/(default)/documents`;

  async function call(method, body){
    const res = await fetch(`https://firestore.googleapis.com/v1/${docs}:${method}`,
      { method: 'POST', body: JSON.stringify(body) });
    if(!res.ok) throw new Error(`Firestore ${res.status}`);
    return res.json();
  }

  /* ---------- キリ番カウンター ---------- */
  // 100〜900の100刻み、1000刻み、ゾロ目、1234 など
  function isKiriban(n){
    const s = String(n);
    return n >= 100 && ((n < 1000 && n % 100 === 0) || n % 1000 === 0
      || /^(\d)\1+$/.test(s) || '123456789'.startsWith(s));
  }

  function showCount(n){
    $('counter').textContent = pad(n, 8);
    $('counterFake').hidden = true;
    let next = n + 1;
    while(!isKiriban(next)) next++;
    $('nextKiriban').textContent = `次のキリ番は ${next} です`;
    $('nextKiriban').hidden = false;
    if(isKiriban(n)){
      const link = document.createElement('a');
      link.href = `./bbs.html?kiriban=${n}`;
      link.textContent = 'BBSに報告する（踏み逃げ禁止）';
      $('kiriban').replaceChildren(`☆★ キリ番 ${n} おめでとう！！ ★☆`, document.createElement('br'), link);
      $('kiriban').hidden = false;
    }
  }

  async function count(){
    // 同じタブでの再読み込みは数えない（リロードでキリ番を狙うのは反則）
    const seen = Number(sessionStorage.getItem('nazoCount'));
    if(seen){ showCount(seen); return; }
    try{
      const res = await call('commit', { writes: [{ transform: {
        document: `${docs}/counters/top`,
        fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }]
      }}]});
      const n = Number(res.writeResults[0].transformResults[0].integerValue);
      sessionStorage.setItem('nazoCount', n);
      showCount(n);
    }catch(err){
      console.error(err);
      $('counter').textContent = '--------';
      $('counterFake').textContent = '（カウンター故障中）';
    }
  }
  if($('counter') && projectId) count();

  /* ---------- 掲示板 ---------- */
  const form = $('bbsForm');
  if(!form) return;
  const PAGE = 50;
  const FIRST_NO = 1231; // 過去ログ（1201〜1230）の続き
  const COOLDOWN_MS = 20000;
  const live = $('liveList');
  const status = $('bbsStatus');
  const more = $('bbsMore');
  const submit = $('bbsSubmit');

  const kiriban = new URLSearchParams(location.search).get('kiriban');
  if(/^\d{3,9}$/.test(kiriban || '')){
    form.title.value = `キリ番 ${kiriban} 踏みました`;
    form.msg.value = `キリ番 ${kiriban} を踏んだので報告です。`;
  }

  const dateFormat = new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function render({ no, name, title, body, date }){
    const el = document.createElement('article');
    el.className = 'post';
    const head = document.createElement('div');
    head.className = 'postHead';
    const who = document.createElement('b');
    who.textContent = name;
    head.append(`[${no}] ${title}　`, who, `　${dateFormat.format(date)}`);
    const text = document.createElement('div');
    text.className = 'postBody';
    text.textContent = body;
    el.append(head, text);
    return el;
  }

  const input = () => ({
    name: form.handle.value.trim() || '名無し',
    title: form.title.value.trim() || '（無題）',
    body: form.msg.value.trim()
  });

  if(!projectId){
    let no = FIRST_NO;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const post = input();
      if(!post.body) return;
      live.prepend(render({ ...post, no: no++, date: new Date() }));
      form.reset();
      status.textContent = '投稿しました（風）。※リロードで消えます';
    });
    return;
  }

  submit.textContent = '投稿';
  $('bbsHint').textContent = '※投稿は保存され、誰でも読めます。自分では消せません。';

  let nextNo = 0;
  let cursor = null;

  async function loadPage(){
    const query = {
      from: [{ collectionId: 'posts' }],
      orderBy: [
        { field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' },
        { field: { fieldPath: '__name__' }, direction: 'DESCENDING' }
      ],
      limit: PAGE
    };
    if(cursor) query.startAt = { values: cursor, before: false };
    const found = (await call('runQuery', { structuredQuery: query }))
      .filter((r) => r.document).map((r) => r.document);
    found.forEach(({ fields: f }) => live.append(render({
      no: nextNo--, name: f.name.stringValue, title: f.title.stringValue,
      body: f.body.stringValue, date: new Date(f.createdAt.timestampValue)
    })));
    const last = found[found.length - 1];
    if(last) cursor = [last.fields.createdAt, { referenceValue: last.name }];
    more.hidden = found.length < PAGE;
  }

  async function reload(){
    status.textContent = '読み込み中…';
    try{
      const total = await call('runAggregationQuery', { structuredAggregationQuery: {
        structuredQuery: { from: [{ collectionId: 'posts' }] },
        aggregations: [{ alias: 'n', count: {} }]
      }});
      nextNo = FIRST_NO - 1 + Number(total[0].result.aggregateFields.n.integerValue);
      cursor = null;
      live.replaceChildren();
      await loadPage();
      status.textContent = live.children.length ? '' : 'まだ投稿がない。最初の一人になれる。';
    }catch(err){
      console.error(err);
      status.textContent = '投稿を読み込めませんでした。時間をおいて開き直してください。';
    }
  }

  more.addEventListener('click', async () => {
    more.disabled = true;
    try{ await loadPage(); }
    catch(err){ console.error(err); status.textContent = '続きを読み込めませんでした。'; }
    more.disabled = false;
  });

  let lastPost = 0;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const post = input();
    if(!post.body){ alert('本文を書いてください。'); return; }
    if(Date.now() - lastPost < COOLDOWN_MS){ alert('連投は20秒あけてください。まず深呼吸。'); return; }
    submit.disabled = true;
    try{
      await call('commit', { writes: [{
        update: { name: `${docs}/posts/${crypto.randomUUID()}`, fields: {
          name: { stringValue: post.name }, title: { stringValue: post.title }, body: { stringValue: post.body }
        }},
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false }
      }]});
      lastPost = Date.now();
      form.title.value = '';
      form.msg.value = '';
      await reload();
    }catch(err){
      console.error(err);
      alert('投稿できませんでした。文章は残してあるので、時間をおいて試してください。');
    }
    submit.disabled = false;
  });

  reload();
})();
