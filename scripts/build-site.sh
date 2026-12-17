#!/bin/bash
# matgim.app 에 올릴 폴더를 만든다: site/ + 사장님 앱 PC 웹판(/owner).
#   bash scripts/build-site.sh   →  dist/site  (이 폴더를 Netlify에 끌어다 놓는다)
# 공개 키(publishable)만 들어간다. 비밀 키는 넣지 않는다.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT="$ROOT/dist/site"
rm -rf "$OUT"
mkdir -p "$OUT"
cp -R "$ROOT/site/." "$OUT/"
cd "$ROOT/apps/owner"
# .env(시연 로그인)는 읽지 않고, 실제 서버 값만 넣는다
EXPO_NO_DOTENV=1 CI=1 \
EXPO_WEB_BASE_URL=/owner \
EXPO_PUBLIC_SUPABASE_URL=https://thjlhkjsagusfcfhauon.supabase.co \
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_E9mnUBqiVUyXI3aWNd7kgw_ab4nQvPj \
EXPO_PUBLIC_SITE_URL=https://matgim.app \
EXPO_PUBLIC_WEB_URL=https://matgim.app \
  npx expo export --platform web --output-dir "$OUT/owner"
echo "done: $OUT"
