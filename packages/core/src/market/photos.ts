import { Platform } from 'react-native';

import { DEMO_KITS } from '../biz/demo-kits';
import type { IndustryId } from '../biz/industries';
import type { DemoPhotos } from '../biz/seed';

/**
 * 웹 시연판의 업종별 예시 사진 (public/demo/). 앱(iOS·안드로이드)에서는 없어서 그림으로 대신한다.
 * 사장님 앱과 손님 앱이 같이 쓴다.
 */
export function demoPhotoSet(industry: IndustryId = 'carwash'): DemoPhotos | undefined {
  if (Platform.OS !== 'web') return undefined;
  const base = ((globalThis as { __MB?: string }).__MB ?? '') + '/demo/';
  if (industry !== 'carwash') {
    // 다른 업종: public/demo/<업종>/ 의 대표 사진 1 · 작업 사진 3 · 맡을 때 1 · 끝난 뒤 1
    const u = (n: string) => `${base}${industry}/${n}.jpg`;
    return {
      cover: u('cover'),
      gallery: DEMO_KITS[industry].gallery.map((caption, i) => ({ uri: u(`g${i + 1}`), caption })),
      front: u('before'),
      after: u('after'),
    };
  }
  const u = (n: string) => `${base}${n}.jpg`;
  return {
    cover: u('cover'),
    logo: u('logo'),
    gallery: [
      { uri: u('g-foam'), caption: '거품 손세차' },
      { uri: u('g-coating'), caption: '유리막 코팅 후' },
      { uri: u('g-interior'), caption: '실내 청소' },
      { uri: u('g-wheel'), caption: '휠 철분 제거' },
      { uri: u('g-after'), caption: '디테일링 완료' },
      { uri: u('g-lounge'), caption: '대기 공간' },
    ],
    front: u('job-front'),
    scratch: u('job-scratch'),
    after: u('job-after'),
    hood: u('ex-hood'),
    seat: u('ex-seat'),
  };
}
