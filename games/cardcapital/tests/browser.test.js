// 画面テスト（Playwright が必要）: node tests/browser.test.js [公開URL か -] [画像の保存先]
const fs = require('fs'), http = require('http'), path = require('path'), { chromium, devices } = require('playwright');
const out = process.argv[3]; const fake = require('../../common/tests/fake-store.js'); let base = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null, bad = 0;
const ok = (n, pass, note = '') => { console.log(pass ? 'ok  ' : 'FAIL', n, note); if(!pass) bad++; };
const root = path.join(__dirname, '../../..');
const shot = (p, n) => out && p.screenshot({ path: `${out}${n}.png` });
const phase = (p, s) => p.waitForFunction((x) => (CAPITAL.screen === 'game' ? CAPITAL.G.phase : CAPITAL.screen) === x, s, { timeout: 15000 });
const now = (p) => p.evaluate(() => CAPITAL.screen === 'game' ? CAPITAL.G.phase : CAPITAL.screen);
const mine = (p) => p.waitForFunction(() => CAPITAL.G.phase !== 'CARD_PLAY' || CAPITAL.G.card.turn === 0, null, { timeout: 15000 });
(async () => {
  if(!base) base = await new Promise((done) => { const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' }; const s = http.createServer((q, a) => { const f = path.join(root, path.normalize(q.url.split('?')[0])); fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); a.end(b); }); }).listen(0, () => done(`http://localhost:${s.address().port}/games/cardcapital/index.html`)); });
  const browser = await chromium.launch();
  const open = async (o = {}, prefs = { speed: 0 }, init) => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...o }); if(init) await c.addInitScript(init); await fake(c);
    const p = await c.newPage(); p.outside = []; p.on('pageerror', (e) => ok('エラーなし', false, e.message)); p.on('request', (r) => { if(new URL(r.url()).host !== new URL(base).host && !r.url().startsWith('https://firestore.googleapis.com/')) p.outside.push(r.url()); });
    await p.goto(`${base}?debug=1`); if(prefs && !init){ await p.evaluate((x) => localStorage.setItem('cardCapital', JSON.stringify(x)), prefs); await p.reload(); } return p;
  };
  const begin = async (p, seed = 7) => { await p.click('[data-do=setup]'); await p.fill('[name=seed]', String(seed)); await p.click('#setup .main'); await phase(p, 'ROUND_START'); };
  const playTurn = async (p) => { // 出せるいちばん弱い組を画面から出す
    const pick = await p.evaluate(() => { const g = CAPITAL.G, s = CapitalCore.setsFor(g, 0); return s[0] || null; });
    if(!pick) return p.click('[data-do=pass]');
    await p.click(`[data-card="${pick[0]}"]`); await p.click('[data-do=play]');
  };
  const jobs = {
    async 'キーボードだけで1シーズン'(){
      const p = await open(); await p.keyboard.press('Enter'); await phase(p, 'setup'); await p.focus('[name=seed]'); await p.keyboard.type('20'); await p.keyboard.press('Enter'); await phase(p, 'ROUND_START'); await p.waitForTimeout(50);
      let turns = 0, bids = 0, trades = 0;
      for(let guard = 0; guard < 900; guard++){
        const at = await now(p); if(at === 'FINAL') break;
        if(at === 'CARD_PLAY'){
          await mine(p); if(await now(p) !== 'CARD_PLAY') continue;
          const plan = await p.evaluate(() => { const g = CAPITAL.G, h = g.players[0].hand, s = CapitalCore.setsFor(g, 0)[0]; return s ? h.indexOf(s[0]) : -1; });
          if(plan < 0){ await p.keyboard.press('p'); turns++; continue; }
          await p.keyboard.press('ArrowRight'); for(let i = 0; i < 13; i++) await p.keyboard.press('ArrowLeft'); for(let i = 0; i < plan; i++) await p.keyboard.press('ArrowRight');
          await p.keyboard.press('Space'); await p.keyboard.press('Enter'); turns++;
        }else if(at === 'CARD_TRADE' && await p.locator('.hand').count()){
          const n = await p.evaluate(() => CAPITAL.G.trade.find((t) => t.winner === 0).count); await p.keyboard.press('ArrowRight'); for(let i = 0; i < n; i++){ await p.keyboard.press('Space'); await p.keyboard.press('ArrowRight'); } await p.keyboard.press('Enter'); trades++;
        }else if(at === 'MARKET_SELECT'){
          const can = await p.locator('#market input:not(:disabled)').count();
          if(can){ await p.focus('#market input:not(:disabled)'); await p.keyboard.press('Space'); await p.focus('#bid'); await p.keyboard.press('ArrowDown'); await p.focus('[data-do=bid]'); await p.keyboard.press('Enter'); bids++; }
          else{ await p.focus('[data-do=skip]'); await p.keyboard.press('Enter'); }
        }else await p.keyboard.press('Enter');
      }
      ok('U01 キーボードだけで決算まで行ける', await now(p) === 'FINAL', `${turns}手 ${bids}入札 ${trades}回お返し`); await shot(p, 'final');
      const g = await p.evaluate(() => { const g = CAPITAL.G; return { check: CapitalCore.check(g), left: g.players.map((x) => x.contracts.length), seasons: CAPITAL.prefs.seasons, names: g.ledger.filter((l) => l.contract).every((l) => g.names[l.contract]) }; });
      ok('収支が合い、契約が残らず、成績が1回だけ付く', g.check === null && g.left.join() === '0,0,0,0' && g.seasons === 1 && g.names, JSON.stringify(g));
      const [file] = await Promise.all([p.waitForEvent('download'), p.click('[data-do=log]')]); ok('記録を書き出せる', JSON.parse(fs.readFileSync(await file.path())).ledger.length > 50);
      await p.reload(); await p.click('[data-do=continue]'); ok('決算を開き直しても成績が増えない', await p.evaluate(() => CAPITAL.prefs.seasons) === 1); ok('ランキング以外の通信なし', !p.outside.length, p.outside.join());
    },
    async 保存(){
      const p = await open(); await begin(p, 11); const cash = () => p.evaluate(() => CAPITAL.G.players.map((x) => x.cash).join());
      await p.click('[data-do=next]'); while(await now(p) === 'CARD_PLAY'){ await mine(p); if(await now(p) === 'CARD_PLAY') await playTurn(p); }
      await p.click('[data-do=next]'); await phase(p, 'MARKET_SELECT'); await p.locator('#market input:not(:disabled)').first().check(); await p.click('[data-do=bid]'); await phase(p, 'MARKET_RESULT'); await p.click('[data-do=next]'); await phase(p, 'ROUND_START');
      const a = await cash(); await p.reload(); await p.click('[data-do=continue]'); ok('E09 期の開始を読み直しても収益は1回', a === await cash() && await now(p) === 'ROUND_START');
      await p.click('[data-do=next]'); await mine(p); const s = await p.evaluate(() => JSON.stringify(CAPITAL.G)); await p.reload(); await p.click('[data-do=continue]'); ok('S01 対戦の途中から続けられる', s === await p.evaluate(() => JSON.stringify(CAPITAL.G)));
      await p.evaluate(() => { const g = JSON.parse(localStorage.getItem('cardCapital.save')); g.players[0].cash += 99999; localStorage.setItem('cardCapital.save', JSON.stringify(g)); }); await p.reload();
      ok('S02 破損を知らせ、1つ前から戻せる', (await p.textContent('#app')).includes('壊れて') && await p.isVisible('[data-do=restore]')); await shot(p, 'broken'); await p.click('[data-do=restore]'); ok('復元後に続けられる', ['ROUND_START', 'CARD_PLAY'].includes(await now(p)));
      await p.click('[data-do=menu]'); await p.click('dialog [data-do=title]'); // ゲームを止める。動いたままだと、CPUの番が壊した保存を上書きする
      await p.evaluate(() => { localStorage.setItem('cardCapital.save', '{こわれた'); localStorage.setItem('cardCapital.save.old', 'x'); localStorage.setItem('cardCapital', '{"speed":"x","volume":9,"hints":null}'); }); await p.reload(); ok('全部壊れても始められる', (await p.textContent('#app')).includes('見つかりません')); await begin(p);
      const q = await open({}, null, () => Object.defineProperty(window, 'localStorage', { get(){ throw new DOMException('no', 'SecurityError'); } })); await begin(q); await q.click('[data-do=next]'); ok('保存できなくても遊べて、知らせる', (await q.textContent('#app')).includes('保存できません'));
    },
    async 速さと結果(){
      const run = async (speed) => { const p = await open({}, { speed }); await begin(p, 33); await p.click('[data-do=next]'); for(let i = 0; i < 4; i++){ await mine(p); if(await now(p) !== 'CARD_PLAY') break; await playTurn(p); } await mine(p); return p.evaluate(() => JSON.stringify([CAPITAL.G.card, CAPITAL.G.random])); };
      const [a, b] = await Promise.all([run(0), run(125)]); ok('S03 速さを変えても結果は同じ', a === b);
    },
    async 操作(){
      const p = await open({}, { speed: 250 }); await shot(p, 'title'); await begin(p, 5); await shot(p, 'start'); await p.click('[data-do=next]'); await mine(p); await shot(p, 'play');
      await p.evaluate(() => { const g = CAPITAL.G; g.card.trick = null; g.card.turn = 0; }); await p.click('.card >> nth=0'); await p.click('.card >> nth=12'); ok('別の数字を押すと選び直し', await p.locator('.card[aria-pressed=true]').count() === 1);
      ok('先頭ではパスできない', await p.isDisabled('[data-do=pass]')); await p.click('[data-do=clear]'); ok('選択解除', await p.locator('.card[aria-pressed=true]').count() === 0);
      await p.click('[data-do=menu]'); await p.click('dialog [data-do=settings]'); await p.check('[data-set=large]'); await p.keyboard.press('Escape'); ok('文字拡大', await p.evaluate(() => document.documentElement.classList.contains('large')) && !await p.isVisible('dialog'));
    },
    async ローカルルール(){
      const p = await open({}, { speed: 250 }); await p.click('[data-do=setup]'); const on = () => p.$$eval('[name=local]:checked', (l) => l.map((e) => e.value).join()), std = 'revolution,trade,fall,eight,jack';
      ok('最初の組み合わせ', await on() === std, await on()); await p.click('[data-v=all]'); ok('ぜんぶON', (await on()).split(',').length === await p.locator('[name=local]').count()); await p.click('[data-v=none]'); ok('ぜんぶOFF', await on() === ''); await p.click('[data-v=default]'); ok('デフォルトに戻る', await on() === std); ok('数が出る', (await p.textContent('#ruleCount')) === '5個ON'); await shot(p, 'setup');
      await p.check('[value=lock]'); await p.uncheck('[value=jack]'); await p.fill('[name=seed]', '5'); await p.click('#setup .main'); await phase(p, 'ROUND_START'); ok('選んだルールで始まる', await p.evaluate(() => Object.keys(CAPITAL.G.local).filter((k) => CAPITAL.G.local[k]).join()) === 'revolution,trade,fall,eight,lock');
      await p.click('[data-do=next]'); await mine(p); // 手札を並べ替えて、効果の出る場面を作る
      const scene = async (rank, patch, name) => { await p.evaluate(([r, patch]) => { const g = CAPITAL.G, all = g.players.flatMap((x) => x.hand), want = all.concat(g.card.played).filter((x) => CapitalCore.RANKS[CapitalCore.rankOf(x)] === r); g.card.played = []; const deck = [...want, ...[...Array(52).keys()].filter((x) => !want.includes(x))]; g.players.forEach((x, i) => { x.hand = deck.slice(i * 13, i * 13 + 13).sort((a, b) => a - b); }); Object.assign(g.card, { turn: 0, trick: null, last: null, passed: [], finished: [], revolution: false, back: false, lock: null, log: [] }); Object.assign(g.local, patch); document.querySelector('[data-do=clear]').disabled = false; document.querySelector('[data-do=clear]').click(); }, [rank, patch]);
        const card = await p.evaluate((r) => CAPITAL.G.players[0].hand.find((x) => CapitalCore.RANKS[CapitalCore.rankOf(x)] === r), rank); await p.click(`[data-card="${card}"]`); await p.click('[data-do=play]'); const t = await p.textContent('.felt') + await p.evaluate(() => (document.querySelector('.call') || {}).textContent); await p.waitForTimeout(100); await shot(p, name); return t; };
      let t = await scene('8', {}, 'cut'); ok('8切りの表示が出て、続けて自分の番', t.includes('8切り！') && t.includes('場が流れた') && await p.evaluate(() => CAPITAL.G.card.turn) === 0);
      t = await scene('J', { jack: true }, 'jack'); ok('イレブンバックの表示が出る', t.includes('11バック！') && t.includes('11バック中') && t.includes('逆！'));
      await p.reload(); ok('ルールの選択を覚えている', await (async () => { await p.click('[data-do=setup]'); return p.isChecked('[value=lock]') && !await p.isChecked('[value=jack]'); })());
    },
    async カード交換(){
      const p = await open(devices['iPhone 13']); await begin(p, 5);
      const to = async (rank) => { await p.evaluate((rank) => { const G = CAPITAL.G; Object.assign(G, { round: 2, phase: 'ROUND_START' }); G.players.forEach((x, i) => { x.rank = rank[i]; }); }, rank); await p.evaluate(() => { const b = document.createElement('button'); b.dataset.do = 'next'; document.body.append(b); b.click(); b.remove(); }); await phase(p, 'CARD_TRADE'); };
      await to([4, 1, 2, 3]); let t = await p.textContent('#app'); ok('負けたら取られたカードとお返しが見える', t.includes('取られた') && await p.locator('.gift').count() === 2 && await p.locator('.gift .card').count() === 4); await shot(p, 'trade-lose');
      await p.click('[data-do=next]'); await p.waitForFunction(() => CAPITAL.G.phase !== 'CARD_TRADE'); ok('そのまま勝負が始まる', true);
      await to([1, 2, 3, 4]); ok('勝つと15枚から選ぶ', await p.locator('.hand .card').count() === 15 && await p.locator('.hand .got').count() === 2); ok('選ぶまで渡せない', await p.isDisabled('[data-do=give]'));
      const ids = await p.$$eval('.hand .card', (l) => l.map((e) => e.dataset.card)); for(const i of [0, 4, 7]) await p.tap(`[data-card="${ids[i]}"]`); ok('違う数字でも選べて、2枚まで', await p.$$eval('.hand [aria-pressed=true]', (l) => l.map((e) => e.dataset.card).join()) === [ids[4], ids[7]].join());
      for(const [w, h] of [[320, 568], [844, 390], [390, 844]]){ await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60); const r = await p.evaluate(() => { const b = document.querySelector('[data-do=give]').getBoundingClientRect(), d = document.querySelector('.dock').getBoundingClientRect(); return [document.documentElement.scrollWidth <= innerWidth, b.bottom <= innerHeight + 1, b.height > 43, d.height < innerHeight * 0.6].join(); }); ok(`交換 ${w}x${h}`, r === 'true,true,true,true', r); await shot(p, `trade-${w}`); }
      await p.tap('[data-do=give]'); await p.waitForFunction(() => CAPITAL.G.phase !== 'CARD_TRADE'); ok('選んだカードが4位へ渡る', await p.evaluate((l) => CAPITAL.G.trade[0].back.join() === l, [ids[4], ids[7]].join()));
    },
    async 都落ち(){
      const p = await open(devices['iPhone 13'], { speed: 600 }); await begin(p, 5); await p.click('[data-do=next]'); await mine(p);
      const win = async (king) => { await p.evaluate((king) => { const g = CAPITAL.G, c = g.card, all = [...Array(52).keys()]; g.round = 2; g.players.forEach((x, i) => { x.rank = i === king ? 1 : i + 2; x.hand = i ? all.slice(i * 13, i * 13 + 13) : [0]; }); Object.assign(c, { turn: 0, trick: null, last: null, passed: [], finished: [], fallen: null, gone: [], back: false, revolution: false, played: all.slice(1, 13), log: [] }); document.querySelector('[data-do=clear]').disabled = false; document.querySelector('[data-do=clear]').click(); }, king); };
      await win(2); await p.tap('[data-card="0"]'); await p.tap('[data-do=play]'); await p.waitForTimeout(150); await shot(p, 'fall');
      ok('都落ちの表示が出る', (await p.textContent('.call')) === '都落ち！！' && (await p.locator('.seat').nth(1).textContent()).includes('4位 都落ち'));
      await p.waitForFunction(() => CAPITAL.G.phase === 'CARD_RESULT', null, { timeout: 60000 }); await shot(p, 'fall-result'); ok('結果にも都落ちと出る', (await p.locator('table tr').last().textContent()).includes('都落ち'));
    },
    async 自分が都落ち(){
      const p = await open(devices['iPhone 13'], { speed: 600 }); await begin(p, 5); await p.click('[data-do=next]'); await mine(p);
      await p.evaluate(() => { const g = CAPITAL.G, c = g.card, all = [...Array(52).keys()]; g.round = 2; g.players.forEach((x, i) => { x.rank = i + 1; x.hand = i === 1 ? [51] : all.slice(i * 12, i * 12 + 12); }); Object.assign(c, { turn: 0, trick: null, last: null, passed: [], finished: [], fallen: null, gone: [], back: false, revolution: false, log: [] }); const held = g.players.flatMap((x) => x.hand); c.played = all.filter((x) => !held.includes(x)); document.querySelector('[data-do=clear]').disabled = false; document.querySelector('[data-do=clear]').click(); });
      await p.tap('[data-card="0"]'); await p.tap('[data-do=play]'); await p.waitForFunction(() => CAPITAL.G.card.fallen === 0); await p.waitForTimeout(150); await shot(p, 'fall-me');
      ok('自分が都落ちしたら知らせて、操作は止まる', (await p.textContent('.reason')).includes('都落ち') && await p.isDisabled('[data-do=play]') && await p.isDisabled('[data-do=pass]'));
      await phase(p, 'CARD_RESULT').catch(() => {}); ok('4位で終わる', await p.evaluate(() => CAPITAL.G.players[0].rank) === 4);
    },
    async 数字の効果(){
      const p = await open(devices['iPhone 13'], { speed: 600 }); await begin(p, 5); await p.click('[data-do=next]'); await mine(p);
      const scene = async (hand, trick = null) => { await p.evaluate(() => { CAPITAL.G.card.turn = 0; }); await p.waitForTimeout(700); /* 残っているCPUのタイマーを待つ */ await p.evaluate(([hand, trick]) => { const g = CAPITAL.G, c = g.card, rest = [...Array(54).keys()].filter((x) => !hand.includes(x) && !(trick || []).includes(x)); for(const k of ['seven', 'ten', 'queen', 'joker', 'run', 'foul', 'spade']) g.local[k] = true; g.round = 1; g.players.forEach((x, i) => { x.hand = i ? rest.filter((_, n) => n % 3 === i - 1).slice(0, 12).sort((a, b) => a - b) : hand; }); Object.assign(c, { turn: 0, trick, last: trick ? 3 : null, passed: [], finished: [], sunk: [], fouls: [], fallen: null, gone: [], ask: null, back: false, revolution: false, chain: false, lock: null, log: [] }); const held = g.players.flatMap((x) => x.hand); c.played = [...Array(54).keys()].filter((x) => !held.includes(x)); document.querySelector('[data-do=clear]') ? 0 : 0; const b = document.createElement('button'); b.dataset.do = 'clear'; document.body.append(b); b.click(); b.remove(); }, [hand, trick]); };
      const fits = async (name) => { for(const [w, h] of [[320, 568], [844, 390], [390, 844]]){ await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60); const r = await p.evaluate((w) => [...document.querySelectorAll('.controls button')].every((e) => { const b = e.getBoundingClientRect(); return b.width > 43 && b.height > 43 && b.bottom <= innerHeight + 1 && b.top >= 0 && b.right <= w; }) && document.documentElement.scrollWidth <= w, w); ok(`${name} ${w}x${h}`, r); await shot(p, `${name}-${w}`); } };
      await scene([0, 1, 16, 50]); await p.tap('[data-card="16"]'); await p.tap('[data-do=play]'); ok('7渡しの画面', (await p.textContent('.reason')).includes('7渡し') && await p.isDisabled('[data-do=choose]')); await p.tap('[data-card="1"]'); await fits('7渡し'); await p.tap('[data-do=choose]'); ok('渡したカードが出る', (await p.textContent('.news')).includes('♦3') && await p.evaluate(() => CAPITAL.G.players[1].hand.includes(1)));
      await scene([0, 1, 36, 50]); await p.tap('[data-card="36"]'); await p.tap('[data-do=play]'); ok('Qボンバーの画面', await p.locator('.nums button').count() === 13); await fits('Qボンバー'); await p.tap('.nums [data-v="0"]'); ok('全員が捨てる', await p.evaluate(() => CAPITAL.G.players.every((x) => x.hand.every((c) => c > 3))) && (await p.textContent('.news')).includes('全員 3'));
      await scene([4, 8, 12, 16, 50, 52]); for(const c of [8, 4, 12]) await p.tap(`[data-card="${c}"]`); ok('階段を1枚ずつ選べる', (await p.textContent('.reason')).includes('♣4〜6') && await p.isEnabled('[data-do=play]')); await shot(p, 'run');
      await scene([8, 9, 12, 52, 53], [0, 1, 2]); await p.tap('[data-card="8"]'); await p.tap('[data-card="9"]'); await p.tap('[data-card="52"]'); ok('ジョーカーを混ぜられる', (await p.textContent('.reason')).includes('5 を3枚')); await p.tap('[data-do=play]'); await p.waitForTimeout(100); await shot(p, 'joker');
      await scene([51]); await p.tap('[data-card="51"]'); await p.tap('[data-do=play]'); ok('反則上がりの知らせ', (await p.textContent('.reason')).includes('反則上がり') && (await p.textContent('.call')).includes('反則上がり'));
    },
    async 小さい画面(){
      const p = await open(devices['iPhone 13']); await begin(p, 5); await p.click('[data-do=next]'); await mine(p);
      const fits = async (label, list) => { for(const [w, h] of [[320, 568], [390, 844], [844, 390], [1280, 720]]){ await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60); const r = await p.evaluate((qs) => { const bad = []; if(document.documentElement.scrollWidth > innerWidth) bad.push(`横にはみ出す ${document.documentElement.scrollWidth}`); for(const e of document.querySelectorAll('.seat div')) if(e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > e.closest('.seat').getBoundingClientRect().right) bad.push('席の文字が切れる'); const dock = document.querySelector('.dock').getBoundingClientRect(), felt = document.querySelector('.felt'); if(felt && felt.getBoundingClientRect().bottom > dock.top + 1) bad.push('場のカードが隠れる'); if(dock.height > innerHeight * 0.55) bad.push('下の枠が大きすぎる'); for(const q of qs) for(const e of document.querySelectorAll(q)){ const b = e.getBoundingClientRect(); if(b.height < 43.5 || b.width < 43.5) bad.push(`${q}が小さい`); if(b.top < 0 || b.bottom > innerHeight + 1) bad.push(`${q}が画面の外`); } return [...new Set(bad)]; }, list); ok(`${label} ${w}x${h}`, !r.length, r.join('、')); if(w < 900) await shot(p, `${label}-${w}`); } await p.setViewportSize({ width: 390, height: 844 }); };
      await fits('対戦', ['[data-do=play]', '[data-do=pass]', '[data-do=clear]', '.hand .card']);
      while(await now(p) === 'CARD_PLAY'){ await mine(p); if(await now(p) === 'CARD_PLAY') await playTurn(p); } await shot(p, 'cardresult'); await p.click('[data-do=next]'); await phase(p, 'MARKET_SELECT'); await shot(p, 'market0'); await p.locator('.offer:has(input:not(:disabled))').first().tap(); await fits('市場', ['[data-do=bid]', '[data-do=skip]', '#bid']); await p.tap('[data-do=bid]'); await phase(p, 'MARKET_RESULT'); await shot(p, 'bids');
    }
  };
  const done = await Promise.allSettled(Object.values(jobs).map((j) => j())); done.forEach((r, i) => { if(r.status === 'rejected') ok(Object.keys(jobs)[i], false, r.reason.message.split('\n').slice(0, 3).join(' ')); });
  await browser.close(); console.log('NG', bad); process.exit(bad ? 1 : 0);
})();
