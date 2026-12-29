// 画面のテスト（Playwright が必要）: node tests/browser.test.js [URL] [画像の保存先]
// file:// と addInitScript の組み合わせはリロードで localStorage が消えることがあるので、http で配信して試す。
const fs = require('fs'), http = require('http'), path = require('path');
const P = require('../core.js'), { chromium, devices } = require('playwright');
const fake = require('../../common/tests/fake-store.js');
const out = process.argv[3];
let url = process.argv[2];
const serve = () => new Promise((done) => {
  const server = http.createServer((q, a) => fs.readFile(path.join(__dirname, '../../..', path.normalize(q.url.split('?')[0])), (err, body) => {
    a.writeHead(err ? 404 : 200, { 'content-type': q.url.includes('.js') ? 'text/javascript' : q.url.includes('.css') ? 'text/css' : 'text/html' }); a.end(body);
  })).listen(0, () => done(`http://localhost:${server.address().port}/games/pulsecourier/index.html`));
});
let bad = 0;
const ok = (name, pass, note = '') => { console.log(pass ? 'ok  ' : 'FAIL', name, note); if(!pass) bad++; };
const until = (p, state) => p.waitForFunction((s) => PULSE.state === s, state, { timeout: 15000 });
const read = (p) => p.evaluate(() => { const s = PULSE.sim; return { n: s.n, y: s.y, vy: s.vy, g: s.g, shield: s.shield, flips: s.log.length, status: s.status, collected: s.collected, arrived: s.arrived }; });
const shot = (p, name) => out && p.screenshot({ path: `${out}${name}.png` });

(async () => {
  url = url || await serve();
  const browser = await chromium.launch();
  const open = async (options = {}, seen = true, search = '?debug=1') => {
    const c = await browser.newContext({ viewport: { width: 960, height: 600 }, ...options });
    await fake(c); const p = await c.newPage(); p.outside = [];
    p.on('pageerror', (e) => ok('エラーなし', false, e.message));
    p.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && ok('コンソールエラーなし', false, m.text()));
    p.on('request', (r) => { if(new URL(r.url()).host !== new URL(url).host && !r.url().startsWith('https://firestore.googleapis.com/')) p.outside.push(r.url()); });
    if(seen) await c.addInitScript(() => { if(!localStorage.getItem('pulseCourier')) localStorage.setItem('pulseCourier', JSON.stringify({ schemaVersion: 1, settings: { guideSeen: true } })); });
    await p.goto(url + search); return p;
  };
  const jobs = [
    async () => { // 初回〜操作〜ポーズ
      const p = await open({}, false);
      await shot(p, 'title');
      await p.click('#start'); ok('T01 初回はガイドが出る', await p.isVisible('#guide')); await shot(p, 'guide');
      await p.click('#guideOk'); await until(p, 'COUNTDOWN');
      await p.keyboard.press('Space'); await until(p, 'PLAYING'); ok('カウントダウン中の入力は無視', (await read(p)).flips === 0);
      await p.keyboard.press('Space'); await p.waitForTimeout(60); let s = await read(p); ok('T02 Space', s.g === -1 && s.flips === 1);
      await p.mouse.click(480, 300); await p.waitForTimeout(60); s = await read(p); ok('T02 クリック', s.g === 1 && s.flips === 2);
      await p.keyboard.down('Space'); for(let i = 0; i < 8; i++) await p.keyboard.down('Space'); await p.waitForTimeout(60); await p.keyboard.up('Space');
      s = await read(p); ok('T03 長押しで増えない', s.flips === 3);
      await p.keyboard.press('Escape'); await until(p, 'PAUSED'); const a = await read(p); await p.waitForTimeout(400); const b = await read(p);
      ok('T14 ポーズ中は進まない', JSON.stringify(a) === JSON.stringify(b)); await shot(p, 'pause');
      await p.keyboard.press('Escape'); await until(p, 'PLAYING'); await p.waitForTimeout(100); const c = await read(p); ok('T14 続きから再開', c.n > a.n && c.n < a.n + 60 && c.flips === a.flips);
      await p.evaluate(() => window.dispatchEvent(new Event('blur'))); ok('T24 画面を離れると自動ポーズ', await p.isVisible('#paused'));
      await p.click('#pauseSettings'); await p.uncheck('#setSfx'); await p.click('#closeSettings'); await p.click('#quit'); await p.reload();
      await p.click('#openSettings'); ok('T16 設定が残る', !(await p.isChecked('#setSfx'))); await shot(p, 'settings'); await p.click('#closeSettings');
      await p.click('#start'); ok('2回目はガイドなし', await p.evaluate(() => PULSE.state) === 'COUNTDOWN');
      await p.context().setOffline(true); await p.evaluate(() => { PULSE.speed = 12; }); await until(p, 'RESULT'); await p.waitForFunction(() => !document.getElementById('retry').disabled); await p.click('#retry'); await until(p, 'PLAYING');
      ok('T25 通信を切っても遊べる', true); ok('T25 ランキング以外の通信なし', p.outside.length === 0, p.outside.join());
    },
    async () => { // 失敗・リトライ連続
      const p = await open(); await p.evaluate(() => { PULSE.speed = 12; }); await p.click('#start');
      await until(p, 'RESULT'); ok('T13 失敗で結果画面', (await p.textContent('#outcome')).startsWith('配送失敗'), await p.textContent('#outcome')); await shot(p, 'fail');
      const best = await p.textContent('#big'); ok('新記録', await p.textContent('#record') === '新記録！', best);
      for(let i = 0; i < 20; i++){
        await p.waitForFunction(() => !document.getElementById('retry').disabled); await p.keyboard.press('Enter');
        if(i === 0){ await until(p, 'COUNTDOWN'); const s = await read(p); ok('T15 初期状態に戻る', s.n === 0 && s.y === 270 && s.shield === 2 && s.collected === 0 && s.flips === 0); }
        if(i === 19) await p.evaluate(() => { PULSE.speed = 1; });
        await until(p, i === 19 ? 'PLAYING' : 'RESULT');
        if(i === 0) ok('同点は新記録にしない', (await p.textContent('#record')).startsWith('自己ベスト'));
      }
      await p.keyboard.press('Space'); await p.waitForTimeout(80); ok('T22 20回リトライ後も1押し1反転', (await read(p)).flips === 1);
      await p.reload(); const kept = await p.textContent('#titleBest'); ok('T16 ベストが残る', kept === best, `${best} → ${kept} / ${await p.evaluate(() => localStorage.getItem('pulseCourier'))}`);
    },
    async () => { // 完走（入力ログの再生）
      const p = await open(), { flips, got } = P.solve(P.generate());
      await p.evaluate((f) => { PULSE.speed = 5; PULSE.script(f); }, flips); await p.click('#start'); await until(p, 'PLAYING');
      for(const [n, name] of [[1500, 'play1'], [4150, 'play2'], [6300, 'play3']]){ await p.waitForFunction((k) => PULSE.sim.n >= k, n); await shot(p, name); }
      await until(p, 'RESULT'); const s = await read(p);
      ok('T12 完走', await p.textContent('#outcome') === '配送完了' && s.collected === got, await p.textContent('#big')); await shot(p, 'clear');
    },
    async () => { // タッチ・大きさ・壊れた保存
      const p = await open(devices['iPhone 13']); await p.tap('#start'); await until(p, 'PLAYING');
      await p.touchscreen.tap(190, 600); await p.waitForTimeout(80); ok('T02 タップ', (await read(p)).flips === 1);
      const cdp = await p.context().newCDPSession(p), points = [{ x: 100, y: 500, id: 1 }, { x: 250, y: 500, id: 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(80); ok('T23 2本指でも1回', (await read(p)).flips === 2); await shot(p, 'portrait');
      await p.tap('#mute'); await p.tap('#pauseButton'); ok('T23 ボタンで反転しない', (await read(p)).flips === 2 && await p.isVisible('#paused'));
      await p.tap('#quit');
      for(const [w, h] of [[390, 844], [320, 568], [844, 390], [667, 375], [960, 540], [1920, 1080]]){
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(60);
        const r = await p.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), v = b('#view'), hud = b('#hud'), foot = b('#foot'), k = v.height / 540; return { in: hud.top >= -1 && foot.bottom <= innerHeight + 1 && v.width <= innerWidth + 1, clear: hud.bottom <= v.top + 45 * k + 12 && foot.top >= v.top + 495 * k - 3, tap: b('#pauseButton').width >= 44 && b('#pauseButton').height >= 44, size: `${Math.round(v.width)}x${Math.round(v.height)}`, ratio: Math.abs(v.width / v.height - 16 / 9) < 0.01 }; });
        ok(`T21 ${w}x${h}`, r.in && r.clear && r.tap && r.ratio, JSON.stringify(r));
      }
      for(const broken of ['{こわれた', '[1,2]', '"x"', 'null', '{"schemaVersion":1,"bestScore":"x","settings":7}']){
        await p.evaluate((v) => localStorage.setItem('pulseCourier', v), broken); const q = await p.context().newPage(); let error = ''; q.on('pageerror', (e) => { error = e.message; });
        await q.goto(url + '?debug=1'); ok('T17 壊れた保存でも起動', !error && await q.textContent('#titleBest') === '0', error || broken); await q.close();
      }
    },
    async () => { // 保存できないブラウザ・別シード
      const c = await browser.newContext(); await fake(c); await c.addInitScript(() => Object.defineProperty(window, 'localStorage', { get(){ throw new DOMException('no', 'SecurityError'); } }));
      const p = await c.newPage(); let error = ''; p.on('pageerror', (e) => { error = e.message; }); await p.goto(url + '?debug=1&seed=5');
      ok('保存できなくても遊べる（通知あり）', !error && (await p.textContent('#notice')).includes('保存できません'), error); ok('T18 開発用シード', await p.evaluate(() => PULSE.course.seed) === 5);
    }
  ];
  const results = await Promise.allSettled(jobs.map((job) => job()));
  results.forEach((r, i) => { if(r.status === 'rejected') ok(`手順${i + 1}`, false, r.reason.message.split('\n')[0]); });
  await browser.close(); console.log('NG', bad); process.exit(bad ? 1 : 0);
})();
