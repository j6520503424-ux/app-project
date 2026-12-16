/** 맡김 업종. 단계 이름·사진 찍을 곳·자주 쓰는 추가 작업은 업종마다 다르다. */
export type IndustryId = 'pet' | 'car' | 'carwash' | 'wash' | 'phone' | 'home' | 'move' | 'clean' | 'fix';

export type Industry = {
  id: IndustryId;
  name: string;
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

export const INDUSTRIES: Industry[] = [
  { id: 'pet', name: '애견미용', stages: ['예약', '입실', '미용 중', '미용 완료', '픽업'], itemLabel: '반려동물', itemHint: '초코 · 푸들 4.2kg', serviceHint: '전체 미용 + 목욕', priceHint: 55000, checks: ['얼굴·눈 주변', '몸통 털 상태', '피부·기존 상처'], addPresets: ['털 엉킴 제거', '예민·입질 추가 케어', '진드기 제거·약욕'] },
  { id: 'car', name: '카센터', stages: ['예약', '입고', '정비 중', '정비 완료', '출고'], itemLabel: '차량', itemHint: '아반떼 · 12가 3456', serviceHint: '엔진오일 교환 + 기본 점검', priceHint: 89000, checks: ['외관 전체', '앞 범퍼·운전석', '타이어 상태'], addPresets: ['브레이크 패드 교체', '배터리 교체', '타이어 위치 교환'] },
  { id: 'carwash', name: '세차장', stages: ['예약', '입고', '세차 중', '세차 완료', '출고'], itemLabel: '차량', itemHint: '쏘나타 · 34나 5678', serviceHint: '손세차 + 실내 청소', priceHint: 50000, checks: ['외관 전체·기존 흠집', '휠·타이어', '실내·시트'], addPresets: ['철분·타르 제거', '실내 스팀 세척', '유리막 코팅'] },
  { id: 'wash', name: '세탁·수선', stages: ['접수 예약', '접수', '세탁 중', '세탁 완료', '수령'], itemLabel: '맡긴 옷', itemHint: '울 코트 1벌', serviceHint: '드라이클리닝', priceHint: 28000, checks: ['옷 전체', '얼룩 부위', '단추·손상 부위'], addPresets: ['특수 얼룩 제거', '안감 수선', '단추 교체'] },
  { id: 'phone', name: '휴대폰 수리', stages: ['예약', '접수', '수리 중', '수리 완료', '수령'], itemLabel: '기기', itemHint: '갤럭시 S23', serviceHint: '액정 교체', priceHint: 180000, checks: ['앞면 파손 부위', '화면 표시', '측면·버튼'], addPresets: ['메인보드 부식 세척', '배터리 교체', '프레임 교정'] },
  { id: 'home', name: '인테리어', stages: ['계약', '착공 전 점검', '시공 중', '준공', '잔금·인계'], itemLabel: '현장', itemHint: '욕실 · 아파트 32평', serviceHint: '욕실 전체 리모델링', priceHint: 6800000, checks: ['기존 벽·타일', '균열·하자 부위', '바닥·배수구'], addPresets: ['방수 재시공', '배관 교체', '환기팬 교체'] },
  { id: 'move', name: '포장이사', stages: ['예약', '출발 전 점검', '운반 중', '도착 확인', '정산'], itemLabel: '이사', itemHint: '24평 → 32평', serviceHint: '포장이사 (5톤)', priceHint: 1300000, checks: ['거실 가구 전체', '큰 가구 흠집', '가전 상태'], addPresets: ['사다리차 추가', '폐기물 처리', '에어컨 이전 설치'] },
  { id: 'clean', name: '청소', stages: ['예약', '작업 전 점검', '청소 중', '청소 완료', '확인·정산'], itemLabel: '현장', itemHint: '입주 청소 · 32평', serviceHint: '입주 청소', priceHint: 450000, checks: ['거실 전체', '주방·후드', '욕실'], addPresets: ['실리콘 재시공', '곰팡이 제거', '새집증후군 시공'] },
  { id: 'fix', name: '가전 수리', stages: ['예약', '방문 점검', '수리 중', '수리 완료', '정산'], itemLabel: '제품', itemHint: '드럼세탁기 12kg', serviceHint: '출장 점검', priceHint: 45000, checks: ['제품 외관', '에러 표시', '작동 상태'], addPresets: ['부품 교체', '패킹 교체', '메인 보드 교체'] },
];

export const industryOf = (id: IndustryId | string | undefined): Industry => INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES[0];
