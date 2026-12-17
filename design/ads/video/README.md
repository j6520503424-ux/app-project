# 카드뉴스 영상: "사장님, 아직도 전화로 예약 받으세요?"

- `cardnews-9x16.mp4`: 릴스·스토리 (1080×1920, 20초, 소리 없음)
- `cardnews-4x5.mp4`: 피드 (1080×1350)
- 소리는 메타 광고 관리자나 인스타 앱에서 음악을 붙이면 됩니다.

흐름: ① 사장님, 아직도 전화로 예약 받으세요? → ② 세차하다 장갑 벗고 / 미용하다 손 닦고 / 수리하다 공구 내려놓고 / 또 전화 받으셨죠?
→ ③ 빈 시간만 열어 두면 끝 (시간 고르기 → 예약 확정) → ④ 쉬는 시간 피함 · 노쇼 손님 확인 · 예약 없이 온 손님은 가게 QR로 (예약 칸 자동 잠김) · 새 예약 문자 알림
→ ⑤ 입점비 0원 · 월 사용료 0원 · 결제된 건만 5% (카드 수수료 포함) → ⑥ 지금 사전 입점 신청

## 기능 소개 영상: "사장님 앱 하나로 이게 다 돼요"

- `features-9x16.mp4` (릴스·스토리, 35초) / `features-4x5.mp4` (피드)
- 흐름: 훅 → 01 바로 확정 예약 → 02 맡을 때 사진 기록 → 03 추가금 문자 동의 → 04 완료 알림 + 결제 → 05 격주 수요일 정산 → 06 등급(5.0→4.5→4.0%, 카드 수수료 포함) → 07 현장 접수(가게 QR → 작업 시간만큼 예약 칸 잠김) → 사전 입점 신청
- 위쪽 진행 막대로 카드뉴스처럼 넘어간다. 사진은 데모용 애견미용 사진(`apps/owner/public/demo/pet`).
- 다시 만들기: `node shot.js <폴더> story frames features.html` (`shot.js` 는 프레임 찍는 Playwright 스크립트)

## 다시 만들기
`cardnews.html` 문구를 고친 뒤, 같은 폴더에 Pretendard 글꼴(Medium·Bold·ExtraBold .otf)과 사진(`../raw` 의 a-45, b-45를 jpg로)을 두고:

```bash
node render.js <폴더> story frames   # 또는 feed
ffmpeg -framerate 30 -i <폴더>/frames/%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 20 -movflags +faststart out.mp4
```
브라우저로 `cardnews.html` 을 열면 그대로 재생해 볼 수 있습니다.
