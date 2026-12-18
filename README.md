# 맡김

손님 앱(`apps/customer`)과 사장님 앱(`apps/owner`)을 한 저장소에서 만든다.
로그인·약관·공통 화면은 `packages/core`에 한 벌만 있고 두 앱이 같이 쓴다.

| 폴더 | 내용 |
|---|---|
| `apps/customer` | 맡김 (손님용, Expo) |
| `apps/owner` | 맡김 사장님 (Expo) |
| `packages/core` | 로그인(휴대폰 문자·카카오·애플), 약관 동의, 전화번호 처리, 공통 화면 |
| `supabase/migrations` | DB 테이블과 권한 규칙 (프로필, 약관 동의, 가게, 가게 꾸미기, 예약, 맡은 일, 사진, 추가 작업, 기록, 결제) |
| `supabase/functions` | 서버 함수: 인증번호 문자(`send-sms`), 알림(`notify-send`), 결제(`pay-start`·`pay-confirm`), 정산 묶기(`payouts-run`) |
| `site` | 웹에 올릴 페이지: 사장님 사전 입점 신청(`index.html`), 나이스페이 결제창(`pay.html`), 개인정보 안내 |
| `docs` | [키만 넣으면 도는 맡김: 연결 안내](docs/연결-안내.md), 광고 계획 |

## 사장님 앱에서 되는 것

1. **가게 등록** — 업종(23개, 5묶음) → 가게 정보 → 사업자등록번호(형식 검사)·정산 계좌
2. **맡은 일** — 예약 손님 도착 → `도착 · 접수`로 일 시작(예약 없이 온 손님은 가게 QR로 직접 접수, 폰 없는 손님만 번호 입력) → 맡을 때 사진 → 추가 작업 동의 요청 → 완료 사진 → 완료 알림 + 결제 요청
3. **예약** — 손님이 가격표에서 고른 예약 요청을 수락 / 거절(이유) / 다른 시간 제안
   - 하루 시간표: 작업 시간만큼 칸을 차지하고, 같은 시간 자리 수만큼 옆으로 나뉜다. 쉬는 시간·막은 시간·지금 시각 표시
   - 시간 막기: 하루 또는 몇 시~몇 시. 손님에게는 '예약 마감'으로만 보인다
   - 답 기한(1·3·12시간): 지나면 자동 취소. 확정된 예약도 시간 바꾸기 제안(손님이 거절하면 원래 시간 유지)
   - 손님 이력(방문·노쇼·취소)과 사장님만 보는 손님 메모, 노쇼 2번 이상 손님은 바로 확정 안 함
   - 예약 기록: 찾기(차량·번호 뒷자리), 상태별 보기, 이번 달 노쇼율
4. **정산** — 등급별 수수료를 뺀 입금액, 다음 입금일, 이번 달 합계, 입금 내역
5. **가게 꾸미기** — 대표 사진·로고, 소개·특징·공지, 가격표, 영업시간, 작업 사진. 손님에게 보이는 화면을 바로 미리 본다
6. **내 가게** — 등급(카드 수수료 포함 기본 5.0% → 실버 4.5% → 골드 4.0%)과 다음 등급까지 남은 단골·후기, 가게 QR, 정보 고치기

지금은 폰 안에 저장한다(`packages/core/src/biz/store.ts`). 실제 문자 인증이 붙으면 같은 모양의 Supabase 저장소로 바꾼다.
손님 동의·결제는 손님 앱과 결제대행사가 붙기 전까지 시연 버튼으로 대신한다.

DB 권한 규칙: 사장님은 자기 가게 일만 보고 고친다. 손님은 자기 일만 본다. 추가금 동의·결제·마지막 단계는 앱이 직접 바꿀 수 없고 서버(문자 인증·결제 웹훅)만 바꾼다.

## 실행

```bash
npm install
npm run customer      # 손님 앱
npm run owner         # 사장님 앱
npm run typecheck
```

`expo start`가 뜨면 휴대폰의 Expo Go로 QR을 찍거나 `w`를 눌러 브라우저로 본다.

## 시연 모드

`.env`에 Supabase 키가 없으면 서버 없이 돈다. 아무 010 번호나 넣고 인증번호 `123456`.

`EXPO_PUBLIC_DEMO_SEED=1`이면 로그인·가게 등록을 건너뛰고 예시 세차장(사진·가격표·예약·맡은 일 포함)으로 바로 들어간다. 사진은 `apps/owner/public/demo/`.

예약은 DB에서 한 번 더 막는다(`20261221000000_profile_bookings.sql`, `20261222000000_booking_detail.sql`): 가격은 가격표에서만 가져오고, `booking_fits`가 작업 시간·영업시간·쉬는 시간·막은 시간·자리 수·30분 전·받는 기간을 검사하고, 상태는 정해진 순서로만 바뀐다. 손님 앱은 `free_slots`로 빈 시간만 받는다(막은 이유는 안 보임). 손님이 오면 `check_in_booking`이 맡은 일을 만든다. 답 기한이 지난 요청은 `expire_booking_requests`가 취소한다(pg_cron을 켜면 5분마다).

## 실제 서버 붙이기

**처음부터 끝까지 순서는 [docs/연결-안내.md](docs/연결-안내.md)에 있다** (SQL 순서, 서버 함수 5개, 나이스페이먼츠·솔라피 키, 웹 주소, 자동 작업, 정산). 아래는 로그인 부분만.

1. Supabase 프로젝트를 만들고 `supabase/migrations`를 적용한다.
2. `.env.example`을 각 앱의 `.env`로 복사해 URL과 anon key를 넣는다.
3. Authentication → Providers
   - Phone: 켠다. 문자는 아래 "인증번호 문자" 순서대로 솔라피로 보낸다.
   - Kakao: 카카오 개발자 콘솔의 REST 키·Client Secret을 넣는다.
   - Apple: iOS 앱에서만 쓴다(번들 ID `kr.matgim.app`, `kr.matgim.owner`).
4. Authentication → URL Configuration의 Redirect URLs에 `matgim://auth/callback`, `matgim-owner://auth/callback`을 넣는다.

카카오·애플로 처음 들어온 사람은 알림을 받을 번호가 없어서, 로그인 직후 휴대폰 번호 연결 화면으로 간다.

## 인증번호 문자 (솔라피)

`supabase/functions/send-sms`가 Supabase의 Send SMS 훅을 받아 솔라피로 문자를 보낸다.

1. Edge Functions → 새 함수 `send-sms` → `index.ts` 내용을 붙여넣고 배포. **JWT 확인(Verify JWT)은 끈다** (훅은 자체 서명으로 확인).
2. Authentication → Hooks → Send SMS → HTTPS → 위 함수 주소 입력 → 비밀값 생성.
3. Edge Functions → Secrets에 넣기: `SEND_SMS_HOOK_SECRET`(2번 비밀값), `SOLAPI_API_KEY`, `SOLAPI_API_SECRET`, `SOLAPI_SENDER`(등록한 발신번호, 숫자만).

비밀값은 코드·채팅·`.env`에 적지 않는다. 앱에 들어가는 건 publishable 키뿐이다.
