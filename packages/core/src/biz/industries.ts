/** 맡김 업종. 손님이 물건·반려동물·차·집을 맡기고 끝나기를 기다리는 일.
 *  단계 이름·사진 찍을 곳·자주 쓰는 추가 작업은 업종마다 다르다. */
export type IndustryId =
  | 'pet' | 'pethotel'
  | 'car' | 'carwash' | 'body' | 'tint' | 'moto' | 'bike'
  | 'wash' | 'shoe' | 'bag' | 'watch' | 'glasses'
  | 'phone' | 'pc' | 'fix' | 'inst'
  | 'home' | 'clean' | 'aircon' | 'plumb' | 'furniture' | 'move';

export type IndustryGroup = '반려동물' | '차·탈것' | '옷·신발·잡화' | '기기 수리' | '집·이사';
export const INDUSTRY_GROUPS: IndustryGroup[] = ['반려동물', '차·탈것', '옷·신발·잡화', '기기 수리', '집·이사'];

export type Industry = {
  id: IndustryId;
  name: string;
  group: IndustryGroup;
  /** 0 접수 · 1 맡을 때 기록 · 2 작업 중 · 3 완료 · 4 인도·정산 */
  stages: [string, string, string, string, string];
  itemLabel: string;
  itemHint: string;
  serviceHint: string;
  priceHint: number;
  /** 맡을 때 꼭 찍어 둘 곳 */
  checks: string[];
  /** 자주 생기는 추가 작업 (금액은 사장님이 정한다) */
  addPresets: string[];
};

type S = Industry['stages'];
const SHOP: S = ['접수 예약', '접수', '작업 중', '작업 완료', '수령'];
const st = (work: string, done: string, base: S = SHOP): S => [base[0], base[1], work, done, base[4]];
const GARAGE: S = ['예약', '입고', '작업 중', '작업 완료', '출고'];
const VISIT: S = ['예약', '방문 점검', '작업 중', '작업 완료', '확인·정산'];

export const INDUSTRIES: Industry[] = [
  // 반려동물
  { id: 'pet', group: '반려동물', name: '애견미용', stages: ['예약', '입실', '미용 중', '미용 완료', '픽업'], itemLabel: '반려동물', itemHint: '초코 · 푸들 4.2kg', serviceHint: '전체 미용 + 목욕', priceHint: 55000, checks: ['얼굴·눈 주변', '몸통 털 상태', '피부·기존 상처'], addPresets: ['털 엉킴 제거', '예민·입질 추가 케어', '진드기 제거·약욕'] },
  { id: 'pethotel', group: '반려동물', name: '애견호텔·유치원', stages: ['예약', '입실', '돌봄 중', '퇴실 준비', '픽업'], itemLabel: '반려동물', itemHint: '초코 · 푸들 4.2kg', serviceHint: '호텔 2박', priceHint: 90000, checks: ['몸 전체 상태', '피부·기존 상처', '맡긴 물품(사료·약)'], addPresets: ['숙박 연장', '퇴실 전 목욕', '약 먹이기'] },

  // 차·탈것
  { id: 'car', group: '차·탈것', name: '카센터', stages: st('정비 중', '정비 완료', GARAGE), itemLabel: '차량', itemHint: '아반떼 · 12가 3456', serviceHint: '엔진오일 교환 + 기본 점검', priceHint: 89000, checks: ['외관 전체', '앞 범퍼·운전석', '타이어 상태'], addPresets: ['브레이크 패드 교체', '배터리 교체', '타이어 위치 교환'] },
  { id: 'carwash', group: '차·탈것', name: '세차장', stages: ['예약', '입고', '세차 중', '세차 완료', '출고'], itemLabel: '차량', itemHint: '쏘나타 · 34나 5678', serviceHint: '손세차 + 실내 청소', priceHint: 50000, checks: ['외관 전체·기존 흠집', '휠·타이어', '실내·시트'], addPresets: ['철분·타르 제거', '실내 스팀 세척', '유리막 코팅'] },
  { id: 'body', group: '차·탈것', name: '판금·도색', stages: st('수리 중', '수리 완료', GARAGE), itemLabel: '차량', itemHint: '그랜저 · 56다 7890', serviceHint: '뒤 범퍼 판금·도색', priceHint: 450000, checks: ['손상 부위 가까이', '외관 전체', '계기판 주행거리'], addPresets: ['범퍼 교체', '옆 패널 추가 도색', '센서 교체'] },
  { id: 'tint', group: '차·탈것', name: '썬팅·블랙박스', stages: st('시공 중', '시공 완료', GARAGE), itemLabel: '차량', itemHint: 'K5 · 78라 1234', serviceHint: '전면 썬팅 + 블랙박스 설치', priceHint: 600000, checks: ['유리 전체', '실내·대시보드', '배선 들어갈 곳'], addPresets: ['측후면 썬팅', '후방 카메라 추가', '상시 전원 케이블'] },
  { id: 'moto', group: '차·탈것', name: '오토바이 정비', stages: st('정비 중', '정비 완료', GARAGE), itemLabel: '오토바이', itemHint: 'PCX 125 · 마포 가 1234', serviceHint: '엔진오일 교환 + 점검', priceHint: 60000, checks: ['외관 전체', '타이어', '계기판 주행거리'], addPresets: ['브레이크 패드 교체', '체인 교체', '배터리 교체'] },
  { id: 'bike', group: '차·탈것', name: '자전거·킥보드 수리', stages: st('수리 중', '수리 완료'), itemLabel: '자전거·킥보드', itemHint: '로드 자전거 · 흰색', serviceHint: '정비 + 브레이크 조정', priceHint: 40000, checks: ['프레임 전체', '바퀴·타이어', '변속기·핸들'], addPresets: ['타이어 교체', '체인 교체', '배터리 점검'] },

  // 옷·신발·잡화
  { id: 'wash', group: '옷·신발·잡화', name: '세탁·수선', stages: st('세탁 중', '세탁 완료'), itemLabel: '맡긴 옷', itemHint: '울 코트 1벌', serviceHint: '드라이클리닝', priceHint: 28000, checks: ['옷 전체', '얼룩 부위', '단추·손상 부위'], addPresets: ['특수 얼룩 제거', '안감 수선', '단추 교체'] },
  { id: 'shoe', group: '옷·신발·잡화', name: '신발 세탁·수선', stages: st('세탁·수선 중', '완료'), itemLabel: '신발', itemHint: '흰 가죽 스니커즈 1켤레', serviceHint: '운동화 세탁', priceHint: 15000, checks: ['신발 전체', '오염·변색 부위', '밑창·뒤축'], addPresets: ['밑창 교체', '뒤축 보강', '염색·복원'] },
  { id: 'bag', group: '옷·신발·잡화', name: '가방·명품 수선', stages: st('수선 중', '수선 완료'), itemLabel: '물건', itemHint: '가죽 숄더백', serviceHint: '모서리 까짐 복원', priceHint: 80000, checks: ['물건 전체', '손상 부위 가까이', '안쪽·부속품'], addPresets: ['가죽 염색', '지퍼 교체', '손잡이 교체'] },
  { id: 'watch', group: '옷·신발·잡화', name: '시계·주얼리 수리', stages: st('수리 중', '수리 완료'), itemLabel: '시계·주얼리', itemHint: '오토매틱 손목시계', serviceHint: '오버홀', priceHint: 250000, checks: ['앞면·유리', '뒷면·각인', '줄·버클'], addPresets: ['유리 교체', '방수 패킹 교체', '줄 교체'] },
  { id: 'glasses', group: '옷·신발·잡화', name: '안경', stages: ['예약', '검사·주문', '제작 중', '제작 완료', '수령'], itemLabel: '안경', itemHint: '뿔테 안경', serviceHint: '누진 렌즈 맞춤', priceHint: 350000, checks: ['안경테 전체', '기존 렌즈 흠집', '코받침·다리'], addPresets: ['렌즈 코팅 추가', '변색 렌즈로 변경', '테 교체'] },

  // 기기 수리
  { id: 'phone', group: '기기 수리', name: '휴대폰·태블릿 수리', stages: st('수리 중', '수리 완료', ['예약', '접수', '', '', '수령']), itemLabel: '기기', itemHint: '갤럭시 S23', serviceHint: '액정 교체', priceHint: 180000, checks: ['앞면 파손 부위', '화면 표시', '측면·버튼'], addPresets: ['메인보드 부식 세척', '배터리 교체', '프레임 교정'] },
  { id: 'pc', group: '기기 수리', name: '컴퓨터·노트북 수리', stages: st('수리 중', '수리 완료', ['예약', '접수', '', '', '수령']), itemLabel: '기기', itemHint: 'LG 그램 15인치', serviceHint: '부팅 불량 점검', priceHint: 50000, checks: ['외관 전체', '화면 상태', '키보드·단자'], addPresets: ['SSD 교체', '메모리 증설', '데이터 복구'] },
  { id: 'fix', group: '기기 수리', name: '가전 수리', stages: st('수리 중', '수리 완료', ['예약', '방문 점검', '', '', '정산']), itemLabel: '제품', itemHint: '드럼세탁기 12kg', serviceHint: '출장 점검', priceHint: 45000, checks: ['제품 외관', '에러 표시', '작동 상태'], addPresets: ['부품 교체', '패킹 교체', '메인 보드 교체'] },
  { id: 'inst', group: '기기 수리', name: '악기 수리', stages: st('수리 중', '수리 완료'), itemLabel: '악기', itemHint: '어쿠스틱 기타', serviceHint: '넥 조정 + 줄 교체', priceHint: 60000, checks: ['악기 전체', '손상 부위', '부속품·케이스'], addPresets: ['브리지 수리', '픽업 교체', '넥 교정'] },

  // 집·이사
  { id: 'home', group: '집·이사', name: '인테리어', stages: ['계약', '착공 전 점검', '시공 중', '준공', '잔금·인계'], itemLabel: '현장', itemHint: '욕실 · 아파트 32평', serviceHint: '욕실 전체 리모델링', priceHint: 6800000, checks: ['기존 벽·타일', '균열·하자 부위', '바닥·배수구'], addPresets: ['방수 재시공', '배관 교체', '환기팬 교체'] },
  { id: 'clean', group: '집·이사', name: '청소', stages: ['예약', '작업 전 점검', '청소 중', '청소 완료', '확인·정산'], itemLabel: '현장', itemHint: '입주 청소 · 32평', serviceHint: '입주 청소', priceHint: 450000, checks: ['거실 전체', '주방·후드', '욕실'], addPresets: ['실리콘 재시공', '곰팡이 제거', '새집증후군 시공'] },
  { id: 'aircon', group: '집·이사', name: '에어컨·가전 청소', stages: st('분해 청소 중', '청소 완료', VISIT), itemLabel: '제품', itemHint: '벽걸이 에어컨 1대', serviceHint: '분해 세척', priceHint: 90000, checks: ['제품 외관', '작동 상태', '설치 주변 벽·바닥'], addPresets: ['실외기 청소', '배수 호스 교체', '항균 코팅'] },
  { id: 'plumb', group: '집·이사', name: '설비·보일러', stages: st('작업 중', '작업 완료', VISIT), itemLabel: '현장', itemHint: '아파트 24평 · 주방', serviceHint: '싱크대 배수 막힘', priceHint: 80000, checks: ['문제 부위', '주변 바닥·벽', '밸브·계량기'], addPresets: ['배관 교체', '누수 탐지', '보일러 부품 교체'] },
  { id: 'furniture', group: '집·이사', name: '가구 수리·리폼', stages: st('수리 중', '수리 완료', ['접수 예약', '접수', '', '', '배송·수령']), itemLabel: '가구', itemHint: '4인 원목 식탁', serviceHint: '상판 긁힘 복원', priceHint: 150000, checks: ['가구 전체', '손상 부위', '다리·아래쪽'], addPresets: ['전체 재도장', '다리 교체', '방문 수거·배송'] },
  { id: 'move', group: '집·이사', name: '포장이사', stages: ['예약', '출발 전 점검', '운반 중', '도착 확인', '정산'], itemLabel: '이사', itemHint: '24평 → 32평', serviceHint: '포장이사 (5톤)', priceHint: 1300000, checks: ['거실 가구 전체', '큰 가구 흠집', '가전 상태'], addPresets: ['사다리차 추가', '폐기물 처리', '에어컨 이전 설치'] },
];

export const INDUSTRY_IDS = INDUSTRIES.map((i) => i.id);

export const industryOf = (id: IndustryId | string | undefined): Industry => INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES[0];

/**
 * 업종별 '자리' 기본값. 가게 등록·시연 때 예약 설정에 넣고, 사장님이 바꾼다.
 * drop: 이 업종의 기본 작업이 '맡겨 두는 일'(며칠 걸림)인지. readyDays: 보통 며칠.
 */
export type SeatDefault = { name: string; count: number; dayCap?: number; drop?: boolean; readyDays?: number; hint: string };
export const SEAT_DEFAULTS: Record<IndustryId, SeatDefault> = {
  pet: { name: '미용사', count: 1, hint: '미용사 수만큼 같은 시간에 받아요.' },
  pethotel: { name: '돌봄 자리', count: 10, hint: '하루에 맡을 수 있는 아이 수예요.' },
  car: { name: '리프트', count: 2, hint: '리프트·작업 자리 수만큼 같은 시간에 받아요.' },
  carwash: { name: '세차 베이', count: 2, hint: '세차 베이 수만큼 같은 시간에 받아요.' },
  body: { name: '입고 자리', count: 1, dayCap: 2, drop: true, readyDays: 3, hint: '판금·도색은 며칠 맡겨 두니 하루에 들일 차 수를 정해요.' },
  tint: { name: '시공 베이', count: 1, hint: '시공 베이 수만큼 같은 시간에 받아요.' },
  moto: { name: '정비대', count: 1, hint: '정비대 수만큼 같은 시간에 받아요.' },
  bike: { name: '수리대', count: 1, hint: '수리대 수만큼 같은 시간에 받아요.' },
  wash: { name: '접수', count: 2, drop: true, readyDays: 3, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  shoe: { name: '접수', count: 2, drop: true, readyDays: 3, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  bag: { name: '접수', count: 1, drop: true, readyDays: 7, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  watch: { name: '접수', count: 1, drop: true, readyDays: 7, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  glasses: { name: '검사실', count: 1, hint: '시력 검사·상담 자리 수예요.' },
  phone: { name: '수리 자리', count: 1, hint: '그 자리에서 고치는 일은 수리 자리 수만큼 받아요.' },
  pc: { name: '접수', count: 1, drop: true, readyDays: 2, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  fix: { name: '기사', count: 1, dayCap: 6, hint: '방문 기사 수만큼 같은 시간에, 하루 최대 건수까지 받아요.' },
  inst: { name: '접수', count: 1, drop: true, readyDays: 5, hint: '맡기고 가는 일이라 접수 시간만 잡아요.' },
  home: { name: '상담·실측', count: 1, dayCap: 3, hint: '앱 예약은 상담·실측 방문이에요. 공사 기간은 계약 뒤 정해요.' },
  clean: { name: '청소팀', count: 1, dayCap: 1, hint: '팀 수만큼, 팀마다 하루에 받을 건수를 정해요.' },
  aircon: { name: '기사', count: 1, dayCap: 5, hint: '기사 수만큼 같은 시간에, 하루 최대 건수까지 받아요.' },
  plumb: { name: '기사', count: 1, dayCap: 5, hint: '기사 수만큼 같은 시간에, 하루 최대 건수까지 받아요.' },
  furniture: { name: '작업 자리', count: 1, dayCap: 2, drop: true, readyDays: 7, hint: '며칠 맡겨 두는 일이라 하루에 받을 건수를 정해요.' },
  move: { name: '이사팀', count: 1, dayCap: 1, hint: '팀마다 하루 1건이 보통이에요.' },
};
export const seatDefault = (id?: string): SeatDefault => SEAT_DEFAULTS[(id as IndustryId) ?? 'car'] ?? SEAT_DEFAULTS.car;
