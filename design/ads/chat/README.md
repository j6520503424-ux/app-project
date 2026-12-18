# 메신저 대화 광고 (matgim-chat-*.mp4, 세차장판 matgim-chat-carwash-*.mp4)

- 9:16 은 키보드가 올라온 화면, 4:5 는 키보드 없이 입력창만.
- 다시 만들기: 이 폴더에 Pretendard-Medium/Bold/ExtraBold.otf 를 두고
  `node render.js <프레임폴더> 1920 "" ad.html` (또는 1350, 세차장판은 carwash.html) → ffmpeg 로 30fps 인코딩.
- 1월 18일 마감이 지나면 이 영상은 내려야 함 (사전 신청 혜택 문구).
- 메신저 회사 로고·이름은 넣지 않음.
- 손님 모으기판: carwash2.html → matgim-chat-carwash-guests-*.mp4 (전화 장면·벨소리 없음)
- 영수증 컨셉: receipt.html → matgim-receipt-*.mp4, 표지 matgim-receipt-cover-*.jpg (여러 업종 사진 모음)

## matgim-founding (창립 가게 번호표)

- `ticket.html` → `node render.js <out> 1920|1350 "" ticket.html`, 소리 `python3 sfx-ticket.py` (26초)
- 문구는 입점 페이지 FAQ의 창립 가게 내용과 같게 유지 (업종별 10곳, 맡김 첫 결제부터 1년, 카드 수수료 3.2
## matgim-founding (창립 가게 번호표)

- `ticket.html` → `node render.js <out> 1920|1350 "" ticket.html`, 소리 `python3 sfx-ticket.py` (26초)
- 문구는 입점 페이지 FAQ의 창립 가게 내용과 같게 유지 (업종별 10곳, 맡김 첫 결제부터 1년, 카드 수수료 3.2%만). 요율이 바뀌면 `#new`·`.why` 고치기
