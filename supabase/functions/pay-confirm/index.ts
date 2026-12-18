// 나이스페이 결제창에서 손님이 인증을 마치면 오는 곳 (returnUrl, POST form).
// 성공(authResultCode=0000): 위변조 값(signature)·주문 금액을 DB와 맞춰 본 뒤 승인 API → DB에 결제 기록(finish_payment) → 앱으로 돌려보냄
// 실패: 주문을 실패로 → 앱으로 돌려보냄
// 나이스페이는 승인 API를 부르지 않으면 돈을 받지 않는다(Server 승인 모델). 그래서 확인이 끝난 뒤에만 승인한다.
//
// Edge Functions → Secrets: NICE_CLIENT_KEY · NICE_SECRET_KEY (pay-start 와 같은 값), NICE_SANDBOX (시험할 때만 1), APP_WEB_URLS (선택)
// SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 알아서 넣어 준다.
// 배포: Verify JWT 끔 (손님 브라우저가 나이스페이 결과를 들고 이리로 온다. 대신 서명·금액·주문을 DB와 맞춰 본다)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: NICE_SANDBOX=1 이면 샌드박스, 아니면 실제 API)
const NICE = Deno.env.get('NICE_API_BASE') ?? (Deno.env.get('NICE_SANDBOX') === '1' ? 'https://sandbox-api.nicepay.co.kr' : 'https://api.nicepay.co.kr');

function returnOk(url: string) {
  if (url.startsWith('matgim://')) return true;
  // Expo Go 시험용 주소는 ALLOW_EXPO_GO=1 일 때만 (실서비스에서는 넣지 않는다)
  if (url.startsWith('exp://') && Deno.env.get('ALLOW_EXPO_GO') === '1') return true;
  const web = (Deno.env.get('APP_WEB_URLS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return web.some((w) => url === w || url.startsWith(w.replace(/\/$/, '') + '/'));
}

const back = (r: string, q: Record<string, string>) => {
  const to = returnOk(r) ? r : 'matgim://pay/done';
  const sep = to.includes('?') ? '&' : '?';
  return new Response(null, { status: 302, headers: { Location: to + sep + new URLSearchParams(q).toString() } });
};

async function sha256hex(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 길이가 같은 두 글자를 시간 차이 없이 비교 */
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const r = u.searchParams.get('r') ?? '';
  if (req.method !== 'POST') return back(r, { ok: '0', msg: '결제 정보가 맞지 않아요.' });

  let f: URLSearchParams;
  try {
    f = new URLSearchParams(await req.text());
  } catch {
    return back(r, { ok: '0', msg: '결제 정보가 맞지 않아요.' });
  }
  const orderId = f.get('orderId') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const ck = Deno.env.get('NICE_CLIENT_KEY') ?? '';
  const sk = Deno.env.get('NICE_SECRET_KEY') ?? '';
  const code = f.get('authResultCode') ?? '';
  if (code !== '0000') {
    if (orderId) await sb.rpc('fail_payment', { p_order: orderId, p_code: code, p_message: (f.get('authResultMsg') ?? '').slice(0, 200) });
    // 나이스페이가 준 문구는 손님 브라우저를 거쳐 와서 누구나 바꿀 수 있다: 앱에는 정해진 문구만 보낸다
    return back(r, { ok: '0', orderId, msg: '결제를 마치지 않았어요. 다시 해 주세요.' });
  }

  const tid = f.get('tid') ?? '';
  const amount = Number(f.get('amount'));
  const authToken = f.get('authToken') ?? '';
  if (!tid || !orderId || !Number.isInteger(amount) || !ck || !sk) return back(r, { ok: '0', orderId, msg: '결제 정보가 맞지 않아요.' });
  // 위변조 확인: hex(sha256(authToken + clientId + amount + SecretKey))
  const want = await sha256hex(authToken + ck + String(amount) + sk);
  if (f.get('clientId') !== ck || !same(f.get('signature') ?? '', want)) {
    console.error('nice signature mismatch', orderId);
    return back(r, { ok: '0', orderId, msg: '결제 정보가 맞지 않아요.' });
  }

  const { data: o } = await sb.from('payment_orders').select('id, amount, status').eq('id', orderId).maybeSingle();
  if (!o) return back(r, { ok: '0', orderId, msg: '주문을 찾지 못했어요.' });
  if (o.status === 'paid') return back(r, { ok: '1', orderId });
  // 결제 전에 서버가 정한 금액과 다르면 승인하지 않는다 (승인 안 하면 돈이 나가지 않는다)
  if (o.status !== 'ready' || o.amount !== amount) return back(r, { ok: '0', orderId, msg: '주문 금액이 맞지 않아요.' });

  const auth = 'Basic ' + btoa(`${ck}:${sk}`);
  const cancel = async (reason: string) => {
    try {
      const c = await fetch(`${NICE}/v1/payments/${encodeURIComponent(tid)}/cancel`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json;charset=utf-8' },
        body: JSON.stringify({ reason, orderId }),
        signal: AbortSignal.timeout(20000),
      });
      const cj = await c.json().catch(() => ({}));
      // 2001 취소 성공, 2013 이미 취소된 거래, 2012 해당 거래 없음(승인이 안 됐음)
      const ok = c.ok && ['0000', '2001', '2013', '2012'].includes(String(cj?.resultCode));
      if (!ok) console.error('nice cancel', c.status, JSON.stringify(cj));
      return ok;
    } catch (e) {
      console.error('nice cancel', e);
      return false;
    }
  };

  let res: Response;
  let pay: Record<string, unknown> & { resultCode?: string; resultMsg?: string; status?: string; payMethod?: string; paidAt?: string };
  try {
    res = await fetch(`${NICE}/v1/payments/${encodeURIComponent(tid)}`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json;charset=utf-8' },
      body: JSON.stringify({ amount }),
      signal: AbortSignal.timeout(25000),
    });
    pay = await res.json();
  } catch (e) {
    // 승인됐는지 모른다: 나이스페이 안내대로 망취소(1시간 안)를 하고 다시 결제하게 한다
    console.error('nice approve network', e);
    const cancelled = await cancel('승인 응답 없음 · 망취소');
    await sb.from('payment_orders').update({ status: 'failed', fail_code: cancelled ? 'NET_CANCELLED' : 'CANCEL_FAILED', fail_message: `승인 응답 없음 / ${tid}`.slice(0, 200) }).eq('id', orderId).neq('status', 'paid');
    return back(r, {
      ok: '0', orderId,
      msg: cancelled ? '결제 확인이 늦어져 취소했어요. 다시 해 주세요.' : '결제 확인이 늦어지고 있어요. 맡김이 확인해 결제를 취소해 드릴게요.',
    });
  }
  if (!res.ok || pay?.resultCode !== '0000' || pay?.status !== 'paid' || Number(pay?.amount) !== amount) {
    console.error('nice approve', res.status, JSON.stringify(pay));
    await sb.rpc('fail_payment', { p_order: orderId, p_code: String(pay?.resultCode ?? res.status), p_message: String(pay?.resultMsg ?? '').slice(0, 200) });
    return back(r, { ok: '0', orderId, msg: '결제 승인에 실패했어요. 다시 해 주세요.' });
  }

  const label = ({ card: '카드', bank: '계좌이체', cellphone: '휴대폰', naverpay: '네이버페이', kakaopay: '카카오페이', payco: '페이코', samsungpay: '삼성페이', ssgpay: 'SSGPAY' } as Record<string, string>)[pay.payMethod ?? ''] ?? '카드';
  const paidAt = pay.paidAt && pay.paidAt !== '0' ? pay.paidAt : new Date().toISOString();
  const { error } = await sb.rpc('finish_payment', { p_order: orderId, p_payment_key: tid, p_amount: amount, p_method: label, p_approved_at: paidAt });
  if (error) {
    // 돈은 나갔는데 기록을 못 남겼으면 바로 취소한다 (손님 돈이 묶이지 않게)
    console.error('finish_payment', error.message);
    const cancelled = await cancel('주문 처리 실패로 자동 취소');
    // 취소까지 실패하면 운영자가 찾을 수 있게 따로 표시한다 (관리 페이지 · payment_orders.fail_code = CANCEL_FAILED)
    await sb.from('payment_orders').update({ status: 'failed', fail_code: cancelled ? 'FINISH_FAILED' : 'CANCEL_FAILED', fail_message: `${error.message} / ${tid}`.slice(0, 200) }).eq('id', orderId).neq('status', 'paid');
    return back(r, {
      ok: '0', orderId,
      msg: cancelled ? '결제를 마무리하지 못해 바로 취소했어요. 다시 해 주세요.' : '결제를 마무리하지 못했어요. 맡김이 확인해 결제를 취소해 드릴게요.',
    });
  }
  return back(r, { ok: '1', orderId });
});
