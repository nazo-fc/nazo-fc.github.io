/* キーワードエリアと飯川涼の日記: secret.js / ryo.js の暗号を、入力された言葉で開ける */
(function(){
  const $ = (id) => document.getElementById(id);
  const { subtle } = crypto;
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const open = (key, box) => subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, key, bytes(box.data));

  // 合っていれば中身、違えば null
  async function unlock(locked, word){
    const base = await subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveKey']);
    const wrap = await subtle.deriveKey(
      { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(locked.salt), iterations: locked.iterations },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    for(const box of locked.keys){
      let raw;
      try{ raw = await open(wrap, box); }catch{ continue; }
      const key = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
      return new TextDecoder().decode(await open(key, locked.body));
    }
    return null;
  }

  // 全角数字や空白、「コーチ」などの敬称は気にしない
  const clean = (s) => s.normalize('NFKC').replace(/\s/g, '').replace(/(コーチ|先生|さん)$/, '');

  function setup(formId, messageId, locked, wrong, onOpen){
    const form = $(formId);
    const message = $(messageId);
    const button = form.querySelector('button');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      button.disabled = true;
      message.textContent = '確認中…';
      try{
        const text = await unlock(locked, clean(form.word.value));
        message.textContent = text === null ? wrong : '';
        if(text !== null) onOpen(text);
      }catch(err){
        console.error(err);
        message.textContent = 'このブラウザでは開けませんでした。';
      }
      button.disabled = false;
    });
  }

  if($('hintForm')) setup('hintForm', 'hintMessage', window.NAZO_SECRET.hint, '卒業年が違います。さては部外者だな？', (text) => {
    $('hintForm').hidden = true;
    $('hint').textContent = `ヒント：${text}`;
    $('hint').hidden = false;
  });
  setup('keywordForm', 'keywordMessage', window.NAZO_SECRET.area, $('keywordForm').dataset.wrong || 'パスワードが違います。走ってこい。', (text) => {
    $('gate').hidden = true;
    $('area').innerHTML = text;
    $('area').hidden = false;
  });
})();
