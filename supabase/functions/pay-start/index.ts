// 손님이 "결제하기"를 누르면: 서버가 금액을 정해 주문을 만들고(start_payment), 나이스페이 결제창 주소를 돌려준다.
// 앱은 그 주소(pay.html)를 열고, 손님이 카드 인증을 마치면 나이스페이가 pay-confirm 으로 결과를 보낸다(POST).
//
// Edge Functions → Secrets (채팅·코드에 적지 않는다)
//   NICE_CLIENT_KEY   나이스페이 가맹점관리자 → 개발정보 → 클라이언트 키 (Server 승인 방식으로 발급). 공개돼도 되는 키
//   NICE_SECRET_KEY   같은 곳의 시크릿 키 (Basic 인증 방식). pay-confirm·refund-run 과 같은 값
//   NICE_SANDBOX      시험할 때만 1 (샌드박스 결제창·API). 실제 결제를 받을 땐 지운다
//   PAY_PAGE_URL      결제창 페이지 주소 = 손님 웹 주소 + /pay.html  예: https://matgim.app/pay.html
//   APP_WEB_URLS      (선택) 웹 손님 앱 주소. 쉼표로 여러 개. 예: https://matgim.app
// SUPABASE_URL · SUPABASE_ANON_KEY 는 Supabase가 알아서 넣어 준다.
// 배포: Verify JWT 켬 (로그인한 손님만)
import { createClient } from 'npm:@supabase/supabase-js@2';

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

/** 나이스페이 상품명은 40바이트까지 (한글 2바이트로 셈). 넘치면 줄이고 큰따옴표·¦ 는 뺀다 */
function goods(name: string) {
  let out = '';
  let n = 0;
  for (const ch of name.replace(/["¦|]/g, '-')) {
    const w = ch.charCodeAt(0) < 128 ? 1 : 2;
    if (n + w > 38) return out + '…';
    out += ch;
    n += w;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { message: 'POST만 받아요' });
  const ck = Deno.env.get('NICE_CLIENT_KEY');
  const page = Deno.env.get('PAY_PAGE_URL');
  if (!ck || !Deno.env.get('NICE_SECRET_KEY') || !page) return json(503, { message: '아직 결제대행사 연결 전이에요. 가게에서 직접 결제해 주세요.' });

  let body: { jobId?: string; points?: number; returnUrl?: string; method?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { message: '요청 모양이 맞지 않아요' });
  }
  const { jobId, points = 0, returnUrl = '' } = body;
  // 손님이 고른 결제 수단 → 나이스페이 결제 수단
  const method = ({ card: 'card', bank: 'bank', phone: 'cellphone' } as Record<string, string>)[body.method ?? 'card'] ?? 'card';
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

  // 나이스페이가 인증 결과를 POST 로 보낼 곳 (돌아갈 앱 주소는 r 로 붙여 둔다)
  const back = `${base}/functions/v1/pay-confirm?r=${encodeURIComponent(returnUrl)}`;
  const q = new URLSearchParams({ ck, o: o.order_id, a: String(o.amount), n: goods(o.order_name), m: method, s: back });
  if (Deno.env.get('NICE_SANDBOX') === '1') q.set('sb', '1');
  return json(200, { url: `${page}?${q.toString()}`, orderId: o.order_id, amount: o.amount, usedPoints: o.used_points });
});
