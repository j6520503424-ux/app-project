# 맡김

손님 앱(`apps/customer`)과 사장님 앱(`apps/owner`)을 한 저장소에서 만든다.
로그인·약관·공통 화면은 `packages/core`에 한 벌만 있고 두 앱이 같이 쓴다.

| 폴더 | 내용 |
|---|---|
| `apps/customer` | 맡김 (손님용, Expo) |
| `apps/owner` | 맡김 사장님 (Expo) |
| `packages/core` | 로그인(휴대폰 문자·카카오·애플), 약관 동의, 전화번호 처리, 공통 화면 |
| `supabase/migrations` | DB 테이블 (프로필, 약관 동의 기록) |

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

## 실제 서버 붙이기

1. Supabase 프로젝트를 만들고 `supabase/migrations`를 적용한다.
2. `.env.example`을 각 앱의 `.env`로 복사해 URL과 anon key를 넣는다.
3. Authentication → Providers
   - Phone: 켠다. 문자는 Send SMS Hook으로 국내 문자 업체(예: 솔라피)에 보낸다.
   - Kakao: 카카오 개발자 콘솔의 REST 키·Client Secret을 넣는다.
   - Apple: iOS 앱에서만 쓴다(번들 ID `kr.matgim.app`, `kr.matgim.owner`).
4. Authentication → URL Configuration의 Redirect URLs에 `matgim://auth/callback`, `matgim-owner://auth/callback`을 넣는다.

카카오·애플로 처음 들어온 사람은 알림을 받을 번호가 없어서, 로그인 직후 휴대폰 번호 연결 화면으로 간다.
