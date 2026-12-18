# python3 make_doc.py → ../docs/스토어-등록.md (문구는 copy.py 에서 가져온다)
import importlib.util, pathlib
spec = importlib.util.spec_from_file_location('c', pathlib.Path(__file__).with_name('copy.py')); c = importlib.util.module_from_spec(spec); spec.loader.exec_module(c)
A = c.APPS
def n(s): return len(s)
def block(k):
    a = A[k]
    return f'''### {a['title']}

| 항목 | 문구 | 글자 수 |
|---|---|---|
| App Store 이름 | {a['ios_name']} | {n(a['ios_name'])}/30 |
| App Store 부제 | {a['ios_sub']} | {n(a['ios_sub'])}/30 |
| App Store 키워드 | `{a['keywords']}` | {n(a['keywords'])}/100 |
| App Store 프로모션 문구 | {a['promo']} | {n(a['promo'])}/170 |
| Play 앱 이름 | {a['gp_name']} | {n(a['gp_name'])}/30 |
| Play 간단한 설명 | {a['gp_short']} | {n(a['gp_short'])}/80 |
| 카테고리 | App Store: {a['ios_cat']} · Play: {a['gp_cat']} | |

설명 (App Store·Play 같은 문구, {n(a['desc'])}/4000자):

```
{a['desc']}
```
'''
doc = f'''# 앱스토어·플레이스토어 등록 자료

두 앱: 손님용 **맡김** (`kr.matgim.app`), 사장님용 **맡김 사장님** (`kr.matgim.owner`).
문구 원본은 `store/copy.py`예요. 고친 뒤 `python3 store/copy.py`로 글자 수를 확인하고 `python3 store/make_doc.py`로 이 문서를 다시 만들어요.

## 1. 한눈에

| 필요한 자료 | 준비된 것 | 남은 일 |
|---|---|---|
| 앱 이름 | 아래 2장 | — |
| 앱 아이콘 | `store/*/appstore/icon-1024.png` (알파 없음), `store/*/play/icon-512.png` | — |
| 소개·설명 문구 | 아래 2장 (앱에 있는 기능만, 숫자는 실제 규정만) | — |
| 스크린샷 | 앱마다 6장. App Store 1290×2796, Play 1080×1920 + 대표 그래픽 1024×500 | — |
| 카테고리 | 손님: 라이프스타일 / 사장님: 비즈니스 | — |
| 개인정보처리방침 | `site/privacy-policy.html` | 서버 지역 칸 채우기, 사이트 주소 확정 |
| 고객지원 연락처 | 070-8983-9337, `site/support.html` | 이메일·운영 시간 정하면 추가 |
| 계정 삭제 (Play 필수, Apple 필수) | 두 앱 안 "회원 탈퇴" + `site/delete-account.html` | 서버 함수 배포 |

## 2. 문구

{block('customer')}
{block('owner')}
### 문구에서 일부러 뺀 것

- 별점·이용자 수·"매출 증가" 같은 숫자나 효과: 아직 실제 자료가 없어요.
- PC 대시보드: 사장님 앱이 넓은 화면을 지원하지만 PC용 웹을 아직 열지 않았어요.
- 카카오 알림톡: 발신 프로필 심사 전이라 "알림"·"문자"로만 적었어요.
- 다른 회사 이름, 결제사·카드사 로고.

## 3. 주소 (사이트: `https://matgim.app`)

| 칸 | 주소 |
|---|---|
| 지원 URL (App Store 필수) | `https://matgim.app/support.html` |
| 개인정보처리방침 URL (두 스토어 필수) | `https://matgim.app/privacy-policy.html` |
| 계정 삭제 URL (Play 데이터 보안 필수) | `https://matgim.app/delete-account.html` |
| 마케팅 URL (선택) | `https://matgim.app/` |

앱 안 약관 링크도 같은 주소를 써요 (`eas.json`의 `EXPO_PUBLIC_SITE_URL`).

## 4. 연령 등급 설문

두 앱 모두 폭력·성적 내용·도박·약물·욕설 같은 항목은 전부 **없음**이에요.
- 사용자 제작 콘텐츠: **있음** (후기 글·사진). 손님 사이 채팅은 없어요.
- 위치 공유: 없음 (지역은 손님이 직접 골라요).
- 앱 안 디지털 상품 판매: 없음 (오프라인 서비스 대금 결제만).
- 등급은 설문을 마치면 스토어가 정해 줘요.

## 5. 개인정보 답변

### App Store "앱 개인정보 보호"

추적(Tracking): **안 함**. 광고 SDK·분석 SDK 없음.

| 데이터 종류 | 손님 앱 | 사장님 앱 | 쓰는 곳 | 사용자와 연결 |
|---|---|---|---|---|
| 연락처 정보 › 전화번호 | ○ | ○ | 앱 기능 | 예 |
| 연락처 정보 › 이름 | — | ○ (대표자) | 앱 기능 | 예 |
| 연락처 정보 › 이메일 | ○ (카카오 로그인 때 받으면) | ○ (같음) | 앱 기능 | 예 |
| 사용자 콘텐츠 › 사진 | ○ (후기·환불 요청) | ○ (작업 사진·통장 사본) | 앱 기능 | 예 |
| 사용자 콘텐츠 › 기타 | ○ (후기 글) | ○ (가게 소개·답글) | 앱 기능 | 예 |
| 구입 항목 › 구입 내역 | ○ | ○ | 앱 기능 | 예 |
| 금융 정보 › 기타 금융 정보 | — | ○ (정산 계좌) | 앱 기능 | 예 |
| 식별자 › 사용자 ID | ○ | ○ | 앱 기능 | 예 |

카드 번호는 나이스페이먼츠 결제창에서 입력하고 맡김은 저장하지 않아요. 그래서 "결제 정보"는 고르지 않아요.

### Google Play "데이터 보안"

- 수집: 위 표와 같은 항목 (개인 정보: 이름·이메일·전화번호·사용자 ID / 금융 정보: 구매 내역, 기타 금융 정보(사장님) / 사진 / 기타 사용자 생성 콘텐츠).
- 공유: **없음**으로 답해요. 가게에 손님 번호를 보여 주는 것은 손님이 예약한 일 처리이고, Supabase·나이스페이먼츠·솔라피는 맡김을 대신해 처리하는 곳(서비스 제공업체)이라 Play 기준의 "공유"가 아니에요.
- 전송 중 암호화: 예 (HTTPS).
- 삭제 요청: 예. 앱 안 탈퇴 + 계정 삭제 URL.
- 필수/선택: 전화번호·사용자 ID 필수, 나머지는 기능을 쓸 때만.

## 6. 심사용 계정과 메모

심사 담당자는 문자를 받을 수 없어요. 제출 전에 아래를 준비해요.

1. Supabase › Authentication › Phone › **Test phone numbers**에 심사용 번호 두 개와 고정 인증번호를 넣어요 (손님용·사장님용 하나씩). 실제로 쓰지 않는 번호로 하세요.
2. 사장님 심사 번호로 한 번 로그인해서 시험 가게를 등록해 둬요 (업종·가격표·사진). 손님 심사 번호로 그 가게에 예약을 하나 넣어 둬요.
3. 시험 가게는 심사가 끝나면 탈퇴로 닫아요.

심사 메모 (App Review Information › Notes, 영어):

```
Matgim connects customers with local service shops where people leave an item or pet and wait (car wash, pet grooming, laundry, repair).
Login: phone number + SMS code. Use the test number and fixed code below (no SMS is sent).
Customer app test number: <번호>  code: <6자리>
Owner app test number: <번호>  code: <6자리>
Payments are for real-world services performed at the shop (guideline 3.1.3(e)); no digital goods are sold, so in-app purchase is not used. Paying is not needed to review the other features.
Account deletion: Me tab (owner app: My Shop tab) > bottom > "회원 탈퇴".
User-generated content (reviews): every review has "신고·차단" (report / block author) under it on the shop page > 후기 tab. Reported reviews and blocked users' reviews are hidden for that user at once, and we review reports within 24 hours. Blocked users can be unblocked in Me tab > "차단한 사용자". Reviews and replies with abusive words are rejected.
```

## 7. 개발자 계정

- **Apple** (연 99달러): 스쿨에이치는 개인사업자라 "개인"으로 가입해요. 스토어의 판매자 이름이 대표자 실명으로 보여요. 회사 이름으로 보이려면 법인 + D-U-N-S 번호가 필요해요.
- **Google Play** (한 번 25달러): 개인 계정으로 새로 만들면 출시 전에 **테스터 12명이 14일 동안** 비공개 테스트를 해야 해요. 조직 계정은 D-U-N-S 번호가 필요하지만 이 조건이 없어요.
- 두 앱은 같은 계정 안에 따로 올려요.

## 8. 제출 전 확인

- [x] iOS `ITSAppUsesNonExemptEncryption: false` (수출 규정 질문 생략)
- [x] 카카오 로그인이 있어서 Apple 로그인도 넣음 (가이드라인 4.8)
- [x] 앱 안 계정 삭제 (가이드라인 5.1.1(v), Play 계정 삭제 정책)
- [x] 카메라·사진 권한 문구가 실제 쓰임과 같음
- [x] 사용자 제작 콘텐츠(가이드라인 1.2): 후기마다 신고·차단, 차단 목록에서 풀기, 욕설 거르기, 약관에 허용하지 않는 내용과 1일 안 처리 명시, 고객센터 연락처
- [ ] 신고는 매일 확인 (`docs/연결-안내.md` 6-2)
- [ ] 사이트 주소 확정 → `EXPO_PUBLIC_SITE_URL`, 개인정보처리방침 서버 지역
- [ ] 심사용 번호·시험 가게 (6장)
- [ ] 나이스페이먼츠 심사 통과 (실결제), 솔라피 발신번호 등록

## 9. 이미지 다시 만들기

`store/src/`에 원본이 있어요.
1. 두 앱을 `EXPO_PUBLIC_DEMO_SEED=1`로 웹 빌드해서 띄우고 `node ss-shoot.js <폴더>`로 화면을 찍어요 ("시연" 띠는 자동으로 가려져요).
2. 찍은 화면과 Pretendard 글꼴(otf)을 `comp.html` 옆에 두고 `node render.js <출력 폴더>`, `node feat.js <출력 폴더>`.
3. 캡션은 `shots.json`에서 고쳐요. 앱에 없는 기능은 적지 않아요.
'''
p = pathlib.Path(__file__).resolve().parent.parent / 'docs' / '스토어-등록.md'
p.write_text(doc); print(p, len(doc))
