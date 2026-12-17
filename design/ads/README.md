# 사장님 모집 광고 이미지

| 파일 | 메시지 | 링크 끝에 붙일 것 |
|---|---|---|
| `ad-P1~P3-4x5.jpg` / `-9x16.jpg` | **메인**: 사장님, 아직도 전화로 예약 받으세요? (세차장·애견미용·휴대폰 수리) | `?src=meta_phone_carwash` · `_pet` · `_repair` |
| `matgim-story-all.mp4` | **A/B 시험 A (스토리형)**: 22초, 여러 업종. 4~7초에 "끝까지 보시면 비용이 나와요" 이탈 방지 문구 | `?src=meta_story_all` |
| `matgim-hook.mp4` | **A/B 시험 B (훅형)**: 15초. 첫 프레임부터 "전화 예약 아직도 받으세요?" → "딱 4가지만" → 실제 앱 화면 1/4~4/4 → 0원 → 신청 | `?src=meta_hook` |
| `matgim-mix.mp4` | **A/B 시험 C (섞은 것)**: 22.5초. 훅형 첫 화면 → 스토리형 공감·업종 장면 → 1/4~4/4 (스토리 그래픽 + 실제 앱 화면) → 0원 → 신청 | `?src=meta_mix` |
| `matgim-story-carwash.mp4` | 스토리·릴스 영상 20초 (세차장 사장님 → 앱 화면 → 입점 신청) | `?src=meta_story_carwash` |
| `ad-A-4x5.jpg` / `ad-A-9x16.jpg` | 고정비 0원 (세차장) | `?src=meta_a` |
| `ad-B-4x5.jpg` / `ad-B-9x16.jpg` | 추가금 문자 동의 (애견미용) | `?src=meta_b` |
| `ad-C-4x5.jpg` / `ad-C-9x16.jpg` | 바로 확정 예약 (휴대폰 수리) | `?src=meta_c` |

- 4x5(1080×1350): 인스타 피드, 9x16(1080×1920): 스토리·릴스 (위아래 안전 영역 비움)
- 배경 사진은 힉스필드로 만든 사진(`raw/`)이고, 글자는 `make.js` 로 얹었다. 문구를 바꾸려면 `make.js` 의 `ads` 를 고치고
  `node make.js <이 폴더> <Pretendard-Medium/Bold/ExtraBold.otf 가 있는 폴더> [P]` (마지막 값을 주면 그 글자로 시작하는 광고만) (글꼴: `npm pack pretendard`).
- 광고 문구·대상·예산은 `docs/광고-계획.md`.

## A/B 시험 (스토리형 vs 훅형 vs 섞은 것)

- 같은 광고 세트·같은 대상·같은 예산으로 두 영상을 같이 돌리고, 링크 끝을 다르게 붙여 어느 쪽에서 신청이 왔는지 본다.
- 볼 숫자: 3초 재생률(첫 화면이 붙잡는지), 끝까지 본 비율(중간 이탈), 링크 클릭률, `?src=` 별 입점 신청 수.
- 훅형 원본은 `hook/` (화면은 `store/src/ss-shoot.js` 로 찍은 실제 앱 화면). `node render.js <프레임 폴더> 30` 뒤 ffmpeg 로 묶는다 (글꼴 otf 는 같은 폴더에).
- 섞은 것 원본은 `mix/`: `mix.js` 가 스토리형(`story.html`: 단계 표시를 넣고 장면 전환을 바로 끊은 사본)과 훅형(`hook/ad.html`)의 장면을 잘라 배속을 바꿔 이어 붙인다. `a/`·`b/` 폴더에 두 광고 파일을 두고 `node mix.js <프레임 폴더>`.
