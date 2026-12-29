#!/bin/sh
# ゲームのドット文字を、使っている字だけに削って games/common/dot.woff2 を作る（字を増やしたら実行）。要 pip install fonttools brotli
# 使い方: sh tools/font.sh DotGothic16-Regular.ttf （https://github.com/google/fonts/tree/main/ofl/dotgothic16 から取る）
cd "$(dirname "$0")/.." || exit 1
cat games/*.html games/*.js games/*/*.html games/*/*.js games/*/*.css assets/config.js > /tmp/nazo-font.txt
pyftsubset "$1" --text-file=/tmp/nazo-font.txt --unicodes="U+0020-007E,U+3000-30FF,U+FF01-FF5E" --flavor=woff2 --output-file=games/common/dot.woff2 --layout-features=''
rm /tmp/nazo-font.txt; ls -l games/common/dot.woff2
