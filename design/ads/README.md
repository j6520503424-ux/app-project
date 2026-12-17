# 사장님 모집 광고 이미지

| 파일 | 메시지 | 링크 끝에 붙일 것 |
|---|---|---|
| `ad-P1~P3-4x5.jpg` / `-9x16.jpg` | **메인**: 사장님, 아직도 전화로 예약 받으세요? (세차장·애견미용·휴대폰 수리) | `?src=meta_phone_carwash` · `_pet` · `_repair` |
| `matgim-story-all.mp4` | 스토리·릴스 영상 22초, 여러 업종 (메인 추천) | `?src=meta_story_all` |
| `matgim-story-carwash.mp4` | 스토리·릴스 영상 20초 (세차장 사장님 → 앱 화면 → 입점 신청) | `?src=meta_story_carwash` |
| `ad-A-4x5.jpg` / `ad-A-9x16.jpg` | 고정비 0원 (세차장) | `?src=meta_a` |
| `ad-B-4x5.jpg` / `ad-B-9x16.jpg` | 추가금 문자 동의 (애견미용) | `?src=meta_b` |
| `ad-C-4x5.jpg` / `ad-C-9x16.jpg` | 바로 확정 예약 (휴대폰 수리) | `?src=meta_c` |

- 4x5(1080×1350): 인스타 피드, 9x16(1080×1920): 스토리·릴스 (위아래 안전 영역 비움)
- 배경 사진은 힉스필드로 만든 사진(`raw/`)이고, 글자는 `make.js` 로 얹었다. 문구를 바꾸려면 `make.js` 의 `ads` 를 고치고
  `node make.js <이 폴더> <Pretendard-Medium/Bold/ExtraBold.otf 가 있는 폴더> [P]` (마지막 값을 주면 그 글자로 시작하는 광고만) (글꼴: `npm pack pretendard`).
- 광고 문구·대상·예산은 `docs/광고-계획.md`.
