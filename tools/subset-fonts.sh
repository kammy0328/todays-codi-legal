#!/bin/sh
# connect.html·connect.js의 글자를 고치면 다시 돌려 주세요. (pip install fonttools brotli)
# 쓰는 법: tools/subset-fonts.sh <todays-codi>/ios/TodaysCodi/Resources/Fonts
# 원본 라이선스(OFL)가 고친 글꼴에 같은 이름을 쓰지 못하게 해서 CodiRound로 바꿔 저장합니다.
set -eu
src="$1"
cd "$(dirname "$0")/.."
for pair in R:400 EB:800; do
  out="fonts/codi-round-${pair#*:}.woff2"
  pyftsubset "$src/NanumSquareRound${pair%:*}.ttf" --text-file=connect.html --text="$(cat connect.js)" \
    --unicodes="U+0020-007E,U+00B7" --name-IDs="0,13,14" --flavor=woff2 --output-file="$out"
  python3 - "$out" <<'PY'
import sys
from fontTools.ttLib import TTFont
font = TTFont(sys.argv[1])
for name_id, text in ((1, "CodiRound"), (2, "Regular"), (4, "CodiRound"), (6, "CodiRound")):
    font["name"].setName(text, name_id, 3, 1, 0x409)
font.save(sys.argv[1])
PY
done
cp "$src/OFL.txt" fonts/OFL.txt
