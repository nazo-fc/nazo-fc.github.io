/* 歴代トップ10の画面テスト（全ゲームと game.html）。Playwright が必要: node common/tests/ranking.test.js [公開URL か -] [画像の保存先] */
const fs = require('fs'), http = require('http'), path = require('path'), { chromium, devices } = require('playwright'), fake = require('./fake-store.js');
const [address, out] = process.argv.slice(2), root = path.join(__dirname, '../../..');
let bad = 0; const ok = (n, pass, note = '') => { console.log(pass ? 'ok  ' : 'FAIL', n, note); if(!pass) bad++; };
const shot = (p, n) => out && p.screenshot({ path: `${out}rank-${n}.png` });
const rowsOf = (n, from = 900, step = 1) => Array.from({ length: n }, (_, i) => ({ name: `選手${i + 1}`, score: from - i * step, at: '2026-12-01T00:00:00Z' }));
const kit = (id) => ({ id, start: (p) => p.click('[data-do=start]'), end: async (p, score) => { await p.waitForFunction(() => GAME.kit.state === 'play'); await p.evaluate((v) => { const s = GAME.sim; s.score = v; GAME.kill(); }, score); await p.waitForFunction(() => GAME.kit.state === 'result'); }, again: '[data-do=retry]', open: '[data-do=ranking]', score: '.big' });
const games = [kit('signalshift'), kit('orbitrelay'), kit('skyparcel'), kit('shatterdrive'),
  { id: 'pulsecourier', prefs: ['pulseCourier', { schemaVersion: 1, settings: { guideSeen: true } }], start: (p) => p.click('#start'), end: async (p) => { await p.evaluate(() => { PULSE.speed = 12; }); await p.waitForFunction(() => PULSE.state === 'RESULT', null, { timeout: 15000 }); }, again: '#retry', open: '#openRanking', score: '#big' },
  { id: 'cardcapital', unit: ' Cr', prefs: ['cardCapital', { speed: 0 }], start: async (p, seed) => { await p.click('[data-do=setup]'); if(seed) await p.fill('[name=seed]', seed); await p.click('#setup .main'); },
    end: async (p) => { await p.evaluate(() => { const K = CapitalCore, G = CAPITAL.G; for(let i = 0; i < 9999 && !(G.phase === 'CARD_RESULT' && G.round === 12); i++){ if(G.phase === 'CARD_PLAY'){ if(G.players[G.card.turn].cpu) K.cpuTurn(G); else{ const s = K.setsFor(G, 0)[0]; if(s) K.play(G, 0, s); else K.pass(G, 0); } } else if(G.phase === 'CARD_TRADE' && G.trade.some((t) => !t.back)) K.giveBack(G, 0, K.chooseGift(G, 0)); else if(G.phase === 'MARKET_SELECT') K.submit(G, 0, null); else K.proceed(G); } for(const p of G.players) for(const c of p.contracts) G.names[c.id] = c.def; document.querySelector('[data-do=next]').click(); }); await p.waitForFunction(() => CAPITAL.G.phase === 'FINAL'); }, again: '[data-do=setup]', open: '[data-do=ranking]' },
  { id: 'ironharbor', prefs: ['ironHarbor', { taught: true }], noSeed: true, start: async (p) => { if(await p.locator('[data-do=setup]').count()) await p.click('[data-do=setup]'); await p.click('[data-do=start]'); },
    end: async (p) => { await p.evaluate(() => { const G = harbor.G, hq = G.cells.find((c) => c.f === 'hq' && c.owner === 1), u = G.units.find((e) => e.side === 0 && e.type === 'INF'); G.units = G.units.filter((e) => e === u || e.q !== hq.q || e.r !== hq.r); Object.assign(u, { q: hq.q, r: hq.r }); hq.cap = 60; hq.capBy = u.id; HarborCore.apply(G, { type: 'CAPTURE', id: u.id }); harbor.settle(); }); await p.waitForFunction(() => harbor.screen === 'result'); }, again: '[data-do=again]', open: '[data-do=rank]' }];
(async () => {
  let base = address && address !== '-' ? address.replace(/\/$/, '') : null;
  if(!base) base = await new Promise((done) => { const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }, s = http.createServer((q, a) => { const f = path.join(root, path.normalize(q.url.split('?')[0])); fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); a.end(b); }); }).listen(0, () => done(`http://localhost:${s.address().port}`)); });
  const browser = await chromium.launch();
  const open = async (page, { rows, status, prefs, view } = {}) => {
    const c = await browser.newContext(view || { viewport: { width: 1280, height: 720 } }), seen = await fake(c, rows, status), p = await c.newPage(); p.seen = seen;
    if(prefs) await c.addInitScript(([k, v]) => { try{ if(!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }catch{} }, prefs);
    p.on('pageerror', (e) => ok(`${page} エラーなし`, false, e.message)); await p.goto(`${base}/${page}`); return p;
  };
  const one = async (g) => {
    const url = `games/${g.id}/index.html?debug=1`, n = (t) => `${g.id} ${t}`, slow = (p) => p.waitForFunction((q) => { const b = document.querySelector(q); return b && !b.disabled; }, g.again);
    { // 1位で登録 → 二重登録なし → 次のプレイで閉じる
      const p = await open(url, { prefs: g.prefs, rows: { [g.id]: rowsOf(3, 5) }, view: devices['iPhone 13'] });
      ok(n('開いただけでは通信しない'), !p.seen.reads.length); await p.click(g.open); await p.waitForSelector('.ranking tr >> visible=true'); ok(n('タイトルから見られる'), await p.locator('.ranking >> visible=true').locator('tr').count() === 3); await shot(p, `${g.id}-list`); await p.locator('.main >> visible=true').last().click();
      await g.start(p); await g.end(p, 777); await p.waitForSelector('#entry >> visible=true', { timeout: 8000 }); ok(n('ランクインで名前を聞く'), (await p.textContent('#entryMessage')).includes('歴代1位'), await p.textContent('#entryMessage'));
      const box = await p.locator('#entry button').boundingBox(); ok(n('登録ボタンが押せる大きさで横にはみ出さない'), box.height >= 43.5 && box.x + box.width <= 390); ok(n('横スクロールなし'), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const was = await p.evaluate((q) => document.querySelector(q)?.textContent, g.score || 'h2'); await slow(p); await p.waitForTimeout(350);
      await p.click('#player'); await p.keyboard.type('wasd P m'); ok(n('名前の入力でゲームが動かない'), await p.inputValue('#player') === 'wasd P m' && await p.isVisible('#entry')); await p.fill('#player', 'あいうえおかきくけこさしすせそ'.slice(0, 12)); await shot(p, `${g.id}-entry`);
      await p.keyboard.press('Enter'); await p.waitForFunction(() => document.querySelector('#entryMessage').textContent === '登録しました！'); await p.waitForTimeout(200);
      const w = p.seen.writes; ok(n('正しい名前と点数で1件だけ登録'), w.length === 1 && w[0].game === g.id && w[0].name === 'あいうえおかきくけこさし' && w[0].score > 0 && !p.seen.refused.length, JSON.stringify(w)); if(g.score) ok(n('画面の点数と同じ'), Number(was) === w[0].score);
      ok(n('表に自分が出る'), (await p.locator('.ranking >> visible=true').locator('tr').first().innerText()).includes(`あいうえおかきくけこさし\t${w[0].score.toLocaleString('en-US')}${g.unit || '点'}`)); await p.locator('[data-ranking] >> visible=true').first().scrollIntoViewIfNeeded(); await shot(p, `${g.id}-done`);
      await p.click(g.again); if(g.id === 'cardcapital') await p.click('#setup .main'); ok(n('次のプレイで登録欄が消える'), !await p.isVisible('#entry') && await p.evaluate(() => document.querySelector('#entryMessage').textContent === ''));
    }
    { // 圏外なら聞かない
      const p = await open(url, { prefs: g.prefs, rows: { [g.id]: rowsOf(10, 999999) } }); await g.start(p); await g.end(p, 777); await p.waitForSelector('.ranking >> visible=true'); await p.waitForTimeout(200); ok(n('11位以下なら聞かない'), !await p.isVisible('#entry') && await p.locator('.ranking >> visible=true').locator('tr').count() === 10); await shot(p, `${g.id}-out`);
    }
    { // 設定前（403）でも遊べる
      const p = await open(url, { prefs: g.prefs, status: { code: 403 } }); await g.start(p); await g.end(p, 777); await p.waitForFunction(() => [...document.querySelectorAll('[data-ranking]')].some((b) => b.textContent.includes('準備中'))); ok(n('読めないときも結果画面は出る'), !await p.isVisible('#entry')); await slow(p); await p.click(g.again); ok(n('その後も遊べる'), true);
    }
    if(!g.noSeed){ // 決まったシードは載せない
      const p = await open(g.id === 'cardcapital' ? url : `${url}&seed=5`, { prefs: g.prefs }); await g.start(p, '5'); await g.end(p, 777); await p.waitForTimeout(400); ok(n('シード指定は載せない'), !p.seen.reads.length && !await p.isVisible('#entry'));
    }
  };
  const jobs = [...games.map((g) => () => one(g)),
    async () => { const p = await open('game.html', { rows: { kamachari: rowsOf(10), shatterdrive: rowsOf(2, 12345) } }); await p.waitForSelector('.ranking'); ok('ゲーセン 最初は1つだけ読む', p.seen.reads.join() === 'kamachari'); const all = p.locator('details.top10 summary'); ok('ゲーセン 8つ並ぶ', await all.count() === 8); await all.last().click(); await p.waitForFunction(() => document.querySelectorAll('.ranking').length === 2); ok('ゲーセン 開いたら読む', (await p.locator('details').last().innerText()).includes('12,345点')); await all.nth(1).click(); await p.waitForFunction(() => document.querySelectorAll('details')[1].innerText.includes('まだ記録がない')); ok('ゲーセン 記録なしの表示', true); await p.screenshot({ path: `${out || '/tmp/'}rank-gamehtml.png`, fullPage: true }); },
    async () => { const p = await open('games/kamachari.html', { rows: { kamachari: rowsOf(3, 50) } }); await p.waitForSelector('.ranking'); await p.evaluate(() => document.dispatchEvent(new CustomEvent('gameover', { detail: { score: 1234 } }))); await p.waitForSelector('#entry >> visible=true'); await p.fill('#player', 'テスト'); await p.click('#entry button'); await p.waitForFunction(() => document.querySelector('#entryMessage').textContent === '登録しました！'); await p.waitForFunction(() => document.querySelector('.ranking').textContent.includes('1,234点')).catch(() => {}); ok('カマチャリ走 今までどおり登録できる', p.seen.writes[0].score === 1234 && (await p.textContent('.ranking')).includes('1,234点')); }];
  const names = [...games.map((g) => g.id), 'game.html', 'kamachari'], done = await Promise.allSettled(jobs.map((j) => j())); done.forEach((r, i) => { if(r.status === 'rejected') ok(names[i], false, r.reason.message.split('\n').slice(0, 3).join(' ')); });
  await browser.close(); console.log('NG', bad); process.exit(bad ? 1 : 0);
})();
