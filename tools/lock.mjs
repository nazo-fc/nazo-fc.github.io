// キーワードエリアの中身を暗号化して assets/secret.js を作る。
// パスワードと元の文章は公開リポジトリに入れないこと。
// 使い方: PASSWORDS=a,b YEAR=xxxx HINT=ヒント node tools/lock.mjs 中身.html
// 飯川涼の日記は: OUT=ryo PASSWORDS=a node tools/lock.mjs 中身.html （assets/ryo.js ができる）
import { readFileSync, writeFileSync } from 'node:fs';
const { subtle } = crypto;
const ITERATIONS = 600000;
const b64 = (buf) => Buffer.from(buf).toString('base64');
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

async function seal(key, bytes){
  const iv = random(12);
  return { iv: b64(iv), data: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}
async function lock(text, words){
  const raw = random(32);
  const salt = random(16);
  const key = await subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const keys = await Promise.all(words.map(async (word) => {
    const base = await subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveKey']);
    const wrap = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    return seal(wrap, raw);
  }));
  return { salt: b64(salt), iterations: ITERATIONS, keys, body: await seal(key, new TextEncoder().encode(text)) };
}

const { PASSWORDS, YEAR, HINT, OUT = 'secret' } = process.env;
if(!PASSWORDS || !process.argv[2] || (OUT === 'secret' && (!YEAR || !HINT))) throw new Error('PASSWORDS と中身のファイルが必要（キーワードエリアは YEAR, HINT も）');
const secret = {
  ...(HINT && { hint: await lock(HINT, [YEAR]) }),
  area: await lock(readFileSync(process.argv[2], 'utf8'), PASSWORDS.split(','))
};
writeFileSync(new URL(`../assets/${OUT}.js`, import.meta.url),
  `/* tools/lock.mjs が作るファイル。直接編集しない。 */\nwindow.NAZO_SECRET = ${JSON.stringify(secret, null, 1)};\n`);
