NAZO.FC

- index.html   TOP（キリ番カウンター）
- about.html   このサイトについて（作った理由）
- 2007.html    2007年の携帯サイト（@peps!）を保存版のスクリーンショットから復元したもの
               原文の誤字や表記は直さない。見つからない本文は創作で埋めない（絵文字だけは想像で描き直した）
- member / diary / gallery / bbs / links .html
- retro.html   旧URL用。TOPへ転送するだけ
- assets/retro.css   全ページ共通の見た目
- assets/config.js   掲示板とカウンターの保存先（Firebase のプロジェクト ID）
- assets/site.js     カウンターと掲示板の動き
- game.html          ゲーセン（ゲームの入口。各ゲームは games/ に1つずつ置く）
- games/hariana/   針穴通し（元 PULSE COURIER。games/pulsecourier/ は転送だけ）
- games/signalshift/ orbitrelay/ skyparcel/  同上（ビリビリ畳、出稼ぎ宇宙人、空飛ぶおばちゃん）
- games/cardcapital/   同上（弱肉強食大富豪）
- games/ironharbor/   同上（ヒゲ提督）
- games/shatterdrive/   同上（街ごと解体屋）
- games/common/      上の3本が使う共通の枠（画面遷移・保存・音）と画面テスト
- games/common/retro.css retro.js  ガラケー時代ふうの見た目とドット絵（全ゲーム共通）
- games/common/dot.woff2  ドット文字 DotGothic16（SIL OFL。使う字だけに削ったもの。字を増やしたら tools/font.sh で作り直す）
- games/ranking.js   歴代トップ10（どのゲームでも使える）
- keyword.html       キーワードエリア（中身は暗号化して assets/secret.js に入れる）
- ryo.html           飯川涼の日記（パスワード付きの小説。本文は暗号化して assets/ryo.js に入れる）
- tools/lock.mjs     その暗号化をする道具。パスワードと元の文章はここに置かない
- firestore.rules    Firebase に貼るルール（変更したら管理画面にも貼り直す）

手元で見る: python -m http.server 8000 → http://localhost:8000/
