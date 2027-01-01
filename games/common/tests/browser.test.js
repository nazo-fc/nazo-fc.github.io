/* 共通の枠(kit.js)を使うゲームの画面テスト。Playwright が必要。
   node common/tests/browser.test.js <ゲームのフォルダ名> [公開URL か -] [画像の保存先] */
const fs = require('fs'), http = require('http'), path = require('path');
const { chromium, devices } = require('playwright');
const [name, address, out] = process.argv.slice(2);
const fake = require('./fake-store.js'); // 歴代トップ10は ranking.test.js で試す
const own = require(path.join(__dirname, '../..', name, 'tests/browser.js')); // { key, boxes, play(ctx) }
let bad = 0, base = address && address !== '-' ? address : null;
const ok = (label, pass, note = '') => { console.log(pass ? 'ok  ' : 'FAIL', label, note); if(!pass) bad++; };
const root = path.join(__dirname, '../..');
const serve = () => new Promise((done) => {
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
  const server = http.createServer((q, a) => { const f = path.join(root, '..', path.normalize(q.url.split('?')[0])); fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); a.end(b); }); }).listen(0, () => done(`http://localhost:${server.address().port}/games/${name}/index.html`));
});
const state = (p, s) => p.waitForFunction((x) => GAME.kit.state === x, s, { timeout: 15000 });
const shot = (p, label) => out && p.screenshot({ path: `${out}${name}-${label}.png` });

(async () => {
  base = base || await serve();
  const browser = await chromium.launch();
  const open = async (options = {}, init) => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...options }); if(init) await c.addInitScript(init); await fake(c);
    const p = await c.newPage(); p.outside = [];
    p.on('pageerror', (e) => ok('エラーなし', false, e.message));
    p.on('request', (r) => { if(new URL(r.url()).host !== new URL(base).host && !r.url().startsWith('https://firestore.googleapis.com/')) p.outside.push(r.url()); });
    await p.goto(`${base}?debug=1`); return p;
  };
  const jobs = {
    async 流れ(){
      const p = await open(); await shot(p, 'title');
      await p.click('[data-do=help]'); await shot(p, 'help'); await p.keyboard.press('Escape'); await state(p, 'title');
      await p.click('[data-do=start]'); await state(p, 'play');
      await p.keyboard.press('Escape'); await state(p, 'paused'); await shot(p, 'pause');
      const freeze = () => p.evaluate(() => JSON.stringify(GAME.sim, (k, v) => k === 'random' ? undefined : v));
      const a = await freeze(); await p.waitForTimeout(500); ok('ポーズ中は何も進まない', a === await freeze());
      await p.click('[data-do=quit]'); await p.click('[data-do=no]'); ok('確認をやめても状態そのまま', a === await freeze() && await p.evaluate(() => GAME.kit.state) === 'paused');
      await p.keyboard.press('Escape'); await state(p, 'play');
      await p.evaluate(() => dispatchEvent(new Event('blur'))); await state(p, 'paused'); ok('画面を離れると自動ポーズ', true);
      await p.click('[data-do=resume]'); await state(p, 'play');
      await p.evaluate(() => GAME.kill()); await state(p, 'result'); await shot(p, 'result');
      const before = await p.textContent('.big'); for(let i = 0; i < 4; i++) await p.keyboard.press('Space', { delay: 5 });
      ok('結果画面の直後の連打で再開しない', await p.evaluate(() => GAME.kit.state) === 'result' && await p.textContent('.big') === before);
      for(let i = 0; i < 10; i++){
        await p.waitForFunction(() => !document.querySelector('[data-do=retry]').disabled); await p.click('[data-do=retry]'); await state(p, 'play');
        if(i === 0){ const s = await p.evaluate(() => [GAME.sim.hp, GAME.sim.score, GAME.sim.combo]); ok('もう一回で初期化', (own.hp === null || s[0] === 3) && s[1] < 50 && s[2] === 0, s.join()); await p.evaluate(() => { GAME.speed = 1; }); }
        await p.evaluate(() => GAME.kill()); await state(p, 'result');
      }
      ok('10回くり返しても動く', true); ok('ランキング以外の通信なし', !p.outside.length, p.outside.join());
      await p.context().setOffline(true); await p.waitForFunction(() => !document.querySelector('[data-do=retry]').disabled); await p.click('[data-do=retry]'); await state(p, 'play'); ok('通信を切っても遊べる', true);
    },
    async 保存(){
      const p = await open(); await p.evaluate(({ key, best }) => localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, ...best, settings: { volume: 9, vibration: false } })), { key: own.key, best: own.best });
      await p.reload(); ok('記録が残る', (await p.textContent('.best')).includes('777'), await p.textContent('.best'));
      await p.click('[data-do=settings]'); ok('設定が残り、範囲外の値は直す', !(await p.isChecked('[data-set=vibration]')) && await p.inputValue('[data-set=volume]') === '1'); await shot(p, 'settings');
      await p.click('[data-do=reset]'); await p.click('[data-do=yes]'); ok('記録を消せる', !(await p.textContent('.best')).includes('777'));
      for(const broken of ['{こわれた', '[1]', '"x"', 'null', '{"schemaVersion":99}', '{"schemaVersion":1,"settings":7}']){
        await p.evaluate(([k, v]) => localStorage.setItem(k, v), [own.key, broken]); await p.reload(); await p.click('[data-do=start]'); await state(p, 'play'); ok('壊れた保存でも遊べる', true, broken);
      }
      const q = await open({}, () => Object.defineProperty(window, 'localStorage', { get(){ throw new DOMException('no', 'SecurityError'); } }));
      await q.click('[data-do=start]'); await state(q, 'play'); await q.evaluate(() => GAME.kill()); await state(q, 'result');
      ok('保存できなくても遊べて、知らせる', (await q.textContent('[class=overlay]:not([hidden]) .notice')).includes('保存できません'));
    },
    async 大きさ(){
      const p = await open(devices['iPhone 13']); await p.tap('[data-do=start]'); await state(p, 'play');
      for(const [w, h] of [[320, 568], [390, 844], [844, 390], [667, 375], [768, 1024], [1280, 720], [1920, 1080]]){
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(80);
        const r = await p.evaluate((list) => {
          const box = list.map((q) => [q, document.querySelector(q).getBoundingClientRect()]), wrong = [];
          for(const [q, b] of box){ if(b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) wrong.push(`${q}がはみ出す`); if(document.querySelector(q).matches('button') && (b.width < 43.5 || b.height < 43.5)) wrong.push(`${q}が小さい ${b.width}x${b.height}`); }
          for(let i = 0; i < box.length; i++) for(let j = i + 1; j < box.length; j++){ const a = box[i][1], b = box[j][1]; if(document.querySelector(box[i][0]).contains(document.querySelector(box[j][0])) || box[i][0] === '#view') continue; if(a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) wrong.push(`${box[i][0]}と${box[j][0]}が重なる`); }
          return wrong;
        }, own.boxes);
        ok(`${w}x${h}`, !r.length, r.join('、')); if([390, 844, 320].includes(w)) await shot(p, `${w}x${h}`);
      }
    },
    固有: () => own.play({ open, ok, state, shot, devices })
  };
  const results = await Promise.allSettled(Object.values(jobs).map((j) => j()));
  results.forEach((r, i) => { if(r.status === 'rejected') ok(Object.keys(jobs)[i], false, r.reason.message.split('\n').slice(0, 2).join(' ')); });
  await browser.close(); console.log('NG', bad); process.exit(bad ? 1 : 0);
})();
