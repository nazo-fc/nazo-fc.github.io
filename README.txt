NAZO.FC

- index.html   TOP（キリ番カウンター）
- about.html   このサイトについて（作った理由）
- member / diary / gallery / bbs / links .html
- retro.html   旧URL用。TOPへ転送するだけ
- assets/retro.css   全ページ共通の見た目
- assets/config.js   掲示板とカウンターの保存先（Firebase のプロジェクト ID）
- assets/site.js     カウンターと掲示板の動き
- keyword.html       キーワードエリア（中身は暗号化して assets/secret.js に入れる）
- tools/lock.mjs     その暗号化をする道具。パスワードと元の文章はここに置かない
- firestore.rules    Firebase に貼るルール（変更したら管理画面にも貼り直す）

手元で見る: python -m http.server 8000 → http://localhost:8000/
