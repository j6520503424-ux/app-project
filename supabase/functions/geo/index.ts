// 가게 주소 → 좌표 (카카오 로컬 API). 손님 앱 '내 주변' · 가까운 순 · 길찾기에 쓴다.
//  - { action: 'search', q }        사장님 앱 주소 검색 (로그인한 사람)
//  - { action: 'shop' }             내 가게 주소로 좌표 찾기 (가게 저장 뒤 앱이 부른다)
//  - { action: 'shop', shopId }     운영자: 그 가게 좌표 다시 찾기
//  - { action: 'missing' }          운영자: 좌표 없는 가게 50곳까지 한 번에
// 손님 위치는 여기로 오지 않는다 (폰 안에서 거리만 계산).
//
// 비밀값: KAKAO_REST_KEY (카카오 개발자 → 내 애플리케이션 → 앱 키 → REST API 키)
// SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 알아서 넣어 준다.
// 배포: Verify JWT 켬 (로그인한 사람만)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export type Hit = { road: string; jibun: string; building: string; zip: string; lat: number; lng: number };

const inKorea = (lat: number, lng: number) => lat >= 33 && lat <= 39 && lng >= 124 && lng <= 132;

async function kakao(path: string, q: string, size: number) {
  const key = Deno.env.get('KAKAO_REST_KEY');
  if (!key) throw new Error('no key');
  const u = new URL('https://dapi.kakao.com' + path);
  u.searchParams.set('query', q);
  u.searchParams.set('size', String(size));
  const r = await fetch(u, { headers: { Authorization: 'KakaoAK ' + key } });
  if (!r.ok) throw new Error('kakao ' + r.status);
  return ((await r.json()) as { documents?: Record<string, unknown>[] }).documents ?? [];
}

type AddrDoc = {
  address_name: string; x: string; y: string;
  road_address?: { address_name: string; building_name?: string; zone_no?: string } | null;
  address?: { address_name: string } | null;
};
type PlaceDoc = { place_name: string; address_name: string; road_address_name: string; x: string; y: string };

/** 주소로 먼저, 없으면 장소 이름(키워드)으로 찾는다 */
async function search(q: string, size: number): Promise<Hit[]> {
  const out: Hit[] = [];
  for (const d of (await kakao('/v2/local/search/address.json', q, size)) as unknown as AddrDoc[]) {
    const lat = Number(d.y), lng = Number(d.x);
    if (!inKorea(lat, lng)) continue;
    out.push({
      road: d.road_address?.address_name ?? '',
      jibun: d.address?.address_name ?? d.address_name,
      building: d.road_address?.building_name ?? '',
      zip: d.road_address?.zone_no ?? '',
      lat, lng,
    });
  }
  if (out.length) return out;
  for (const d of (await kakao('/v2/local/search/keyword.json', q, size)) as unknown as PlaceDoc[]) {
    const lat = Number(d.y), lng = Number(d.x);
    if (!inKorea(lat, lng) || !(d.road_address_name || d.address_name)) continue;
    out.push({ road: d.road_address_name, jibun: d.address_name, building: d.place_name, zip: '', lat, lng });
  }
  return out;
}

/** JWT 안의 aal (운영자 2단계 인증 확인용). getUser 로 서명은 이미 확인했다. */
function aalOf(auth: string) {
  try {
    const p = auth.replace(/^Bearer\s+/i, '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4))) as { aal?: string }).aal ?? '';
  } catch {
    return '';
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { message: 'POST만 받아요' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const authz = req.headers.get('Authorization') ?? '';
  const me = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authz } }, auth: { persistSession: false } });
  const { data: who } = await me.auth.getUser();
  const uid = who.user?.id;
  if (!uid) return json(401, { message: '다시 로그인해 주세요.' });
  if (!Deno.env.get('KAKAO_REST_KEY')) return json(503, { message: '주소 검색을 아직 쓸 수 없어요. 주소를 직접 적어 주세요.' });

  let body: { action?: string; q?: string; shopId?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { message: '요청 모양이 맞지 않아요.' });
  }
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  /** 가게 한 곳: 저장된 주소로 찾아 좌표를 쓴다. 주소가 그사이 바뀌었으면 쓰지 않는다. */
  const locate = async (s: { id: string; address: string }) => {
    const [hit] = await search(s.address, 1);
    if (!hit) return false;
    const { data, error } = await admin.from('shops')
      .update({ lat: hit.lat, lng: hit.lng, located_at: new Date().toISOString() })
      .eq('id', s.id).eq('address', s.address).select('id');
    if (error) console.error('locate', s.id, error.message);
    return !error && !!data?.length;
  };

  try {
    if (body.action === 'search') {
      const q = String(body.q ?? '').trim().replace(/\s+/g, ' ');
      if (q.length < 2 || q.length > 80) return json(400, { message: '주소를 2자 이상 적어 주세요.' });
      return json(200, { hits: await search(q, 10) });
    }

    if (body.action === 'shop' && !body.shopId) {
      const { data: s } = await admin.from('shops').select('id, address').eq('owner_id', uid).is('closed_at', null).maybeSingle();
      if (!s) return json(404, { message: '가게를 먼저 등록해 주세요.' });
      return json(200, { located: await locate(s) });
    }

    // 여기부터 운영자만 (2단계 인증까지)
    const { data: isAdmin } = await admin.from('admins').select('user_id').eq('user_id', uid).maybeSingle();
    if (!isAdmin || aalOf(authz) !== 'aal2') return json(403, { message: '운영자만 할 수 있어요.' });

    if (body.action === 'shop' && body.shopId) {
      const { data: s } = await admin.from('shops').select('id, address').eq('id', body.shopId).maybeSingle();
      if (!s) return json(404, { message: '가게를 찾지 못했어요.' });
      const ok = await locate(s);
      await admin.from('admin_log').insert({ admin_id: uid, action: 'shop_locate', target: s.id, detail: { ok } });
      return json(200, { located: ok });
    }
    if (body.action === 'missing') {
      const { data: list } = await admin.from('shops').select('id, address').is('lat', null).is('closed_at', null).limit(50);
      let done = 0;
      for (const s of list ?? []) if (await locate(s)) done++;
      await admin.from('admin_log').insert({ admin_id: uid, action: 'shop_locate', target: 'missing', detail: { tried: list?.length ?? 0, done } });
      return json(200, { tried: list?.length ?? 0, done });
    }
    return json(400, { message: '모르는 요청이에요.' });
  } catch (e) {
    console.error('geo', (e as Error).message);
    return json(502, { message: '주소를 찾지 못했어요. 잠시 뒤에 다시 해 주세요.' });
  }
});
