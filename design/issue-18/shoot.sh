#!/bin/bash
# 逐页量高度，再按 390 宽 @2x 截图
cd "$(dirname "$0")"
for f in [0-9]*.html; do
  n="${f%.html}"
  H=$(google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --window-size=390,3200 --virtual-time-budget=3000 --dump-dom "file://$PWD/$f" 2>/dev/null | grep -o '<title>H=[0-9]*' | grep -o '[0-9]*$')
  google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=390,$H --virtual-time-budget=3000 --screenshot="$PWD/$n.png" "file://$PWD/$f" >/dev/null 2>&1
  echo "$n H=$H"
done
