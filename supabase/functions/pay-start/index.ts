// 손님이 "결제하기"를 누르면: 서버가 금액을 정해 주문을 만들고(start_payment), 토스페이먼츠 결제창 주소를 돌려준다.
// 앱은 그 주소를 열고, 결제가 끝나면 토스가 pay-confirm 으로 돌려보낸다.
//
// Edge Functions → Secrets (채팅·코드에 적지 않는다)
//   TOSS_SECRET_KEY   토스페이먼츠 개발자센터 → API 개별 연동 키 → 시크릿 키 (test_sk_… 로 먼저 시험, 계약 후 live_sk_…)
//   TOSS_CLIENT_KEY   같은 곳의 클라이언트 키 (test_ck_… / live_ck_…). 공개돼도 되는 키
//   PAY_PAGE_URL      결제창 페이지 주소 = 손님 웹 주소 + /pay.html  예: https://matgim.app/pay.html
//   APP_WEB_URLS      (선택) 웹 손님 앱 주소. 쉼표로 여러 개. 예: https://matgim.app
// 결제창은 토스 공식 JS SDK(v2)로 pay.html 에서 띄운다. PAY_PAGE_URL 이 없으면 토스 결제 생성 API(checkout.url)를 시도한다.
// SUPABASE_URL · SUPABASE_ANON_KEY 는 Supabase가 알아서 넣어 준다.
// 배포: Verify JWT 켬 (로그인한 손님만)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: 토스페이먼츠 실제 API)
const TOSS = Deno.env.get('TOSS_API_BASE') ?? 'https://api.tosspayments.com';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** 결제가 끝나고 돌아갈 곳: 앱(matgim://) 또는 등록한 웹 주소만 (아무 데로나 보내지 않게) */
function returnOk(url: string) {
  if (url.startsWith('matgim://') || url.startsWith('exp://')) return true;
  const web = (Deno.env.get('APP_WEB_URLS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return web.some((w) => url === w || url.startsWith(w.replace(/\/$/, '') + '/'));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { message: 'POST만 받아요' });
  const secret = Deno.env.get('TOSS_SECRET_KEY');
  if (!secret) return json(503, { message: '아직 결제대행사 연결 전이에요. 가게에서 직접 결제해 주세요.' });

  let body: { jobId?: string; points?: number; returnUrl?: string; method?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { message: '요청 모양이 맞지 않아요' });
  }
  const { jobId, points = 0, returnUrl = '' } = body;
  // 손님이 고른 결제 수단 → 토스 결제 수단
  const method = ({ card: 'CARD', bank: 'TRANSFER', phone: 'MOBILE_PHONE' } as Record<string, string>)[body.method ?? 'card'] ?? 'CARD';
  if (!jobId || !returnOk(returnUrl)) return json(400, { message: '요청 모양이 맞지 않아요' });

  // 손님 로그인 그대로 DB 함수를 부른다 (본인 일인지, 금액·포인트는 DB가 정한다)
  const base = Deno.env.get('SUPABASE_URL')!;
  const sb = createClient(base, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc('start_payment', { p_job: jobId, p_points: Math.max(0, Math.floor(points)) });
  if (error || !data?.[0]) return json(400, { message: error?.message ?? '주문을 만들지 못했어요' });
  const o = data[0] as { order_id: string; amount: number; total: number; used_points: number; order_name: string };

  const back = `${base}/functions/v1/pay-confirm?r=${encodeURIComponent(returnUrl)}`;
  const page = Deno.env.get('PAY_PAGE_URL');
  const ck = Deno.env.get('TOSS_CLIENT_KEY');
  let url: string | undefined;
  if (page && ck) {
    // 손님마다 고정된 값(로그인 id). 토스가 권하는 대로 번호·메일처럼 짐작되는 값은 쓰지 않는다
    const { data: who } = await sb.auth.getUser();
    if (!who.user) return json(401, { message: '로그인이 필요해요.' });
    const q = new URLSearchParams({ ck, ckey: who.user.id, o: o.order_id, a: String(o.amount), n: o.order_name, m: method, s: back, f: back + '&fail=1' });
    url = `${page}?${q.toString()}`;
  } else {
    const res = await fetch(`${TOSS}/v1/payments`, {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(secret + ':'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, amount: o.amount, orderId: o.order_id, orderName: o.order_name, successUrl: back, failUrl: back + '&fail=1', flowMode: 'DEFAULT' }),
    });
    const pay = await res.json().catch(() => ({}));
    url = pay?.checkout?.url;
    if (!res.ok || !url) {
      console.error('toss create', res.status, JSON.stringify(pay));
      return json(502, { message: '결제창을 열지 못했어요. 잠시 뒤에 다시 해 주세요.' });
    }
  }
  return json(200, { url, orderId: o.order_id, amount: o.amount, usedPoints: o.used_points });
});
