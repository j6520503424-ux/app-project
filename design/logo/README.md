# 맡김 로고: 번호표

물건을 맡기면 받는 **번호표**에 체크 표시. "맡기고, 다 되면 찾는다".
심볼은 힉스필드(Recraft V4.1 벡터)로 만든 `raw/s1.svg`, 글자 "맡김"은 Pretendard ExtraBold를 패스로 바꿔 붙였다.

| 파일 | 쓰는 곳 |
|---|---|
| `logo.svg` / `png/logo.png` | 밝은 바탕 가로 로고 |
| `logo-dark.svg` / `png/logo-dark.png` | 어두운 바탕 가로 로고 |
| `logo-owner.svg`, `logo-owner-dark.svg` | 맡김 사장님 (신청 페이지 위쪽) |
| `symbol.svg` | 심볼만 (검은 테두리 · 주황 · 흰 체크) |
| `symbol-white.svg` | 주황 바탕 위 (흰 번호표 · 주황 체크) |
| `symbol-orange.svg` | 어두운·흰 바탕 위 (주황 번호표 · 흰 체크) |
| `png/app-icon-customer.png` | 손님 앱 아이콘 (주황 바탕) |
| `png/app-icon-owner.png` | 사장님 앱 아이콘 (검정 바탕) |
| `png/insta-profile.png` | 인스타 프로필 사진 (1080×1080, 동그랗게 잘려도 됨) |
| `png/favicon-*.png` | 웹 파비콘 |

색: 주황 `#FF5A1F` · 검정 `#17191C` · 흰색

다시 만들기: `node build.js <Pretendard-ExtraBold.otf> [opentype.js 있는 node_modules]`
(두 앱의 `assets/images` 아이콘·스플래시·`mark-white.png` 도 같이 바뀐다)
