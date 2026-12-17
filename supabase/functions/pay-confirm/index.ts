// 토스페이먼츠 결제창이 끝나면 돌아오는 곳 (successUrl · failUrl).
// 성공: ?paymentKey=…&orderId=…&amount=… → 주문 금액과 같은지 보고 승인 API → DB에 결제 기록(finish_payment) → 앱으로 돌려보냄
// 실패: ?code=…&message=…&orderId=… → 주문을 실패로 → 앱으로 돌려보냄
//
// Edge Functions → Secrets: TOSS_SECRET_KEY (pay-start 와 같은 값), APP_WEB_URLS (선택)
// SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY 는 Supabase가 알아서 넣어 준다.
// 배포: Verify JWT 끔 (토스가 손님 브라우저를 이리로 보낸다. 대신 금액·주문을 DB와 맞춰 본다)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: 토스페이먼츠 실제 API)
const TOSS = Deno.env.get('TOSS_API_BASE') ?? 'https://api.tosspayments.com';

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

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const p = u.searchParams;
  const r = p.get('r') ?? '';
  const orderId = p.get('orderId') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  if (p.get('fail') === '1') {
    if (orderId) await sb.rpc('fail_payment', { p_order: orderId, p_code: p.get('code') ?? '', p_message: p.get('message') ?? '' });
    // 주소에 붙은 문구는 누구나 바꿀 수 있어 앱에 그대로 보여 주지 않는다
    const msg = p.get('code') === 'PAY_PROCESS_CANCELED' ? '결제를 취소했어요.' : '결제하지 못했어요. 다시 해 주세요.';
    return back(r, { ok: '0', orderId, msg });
  }

  const paymentKey = p.get('paymentKey') ?? '';
  const amount = Number(p.get('amount'));
  if (!paymentKey || !orderId || !Number.isFinite(amount)) return back(r, { ok: '0', orderId, msg: '결제 정보가 맞지 않아요.' });

  const { data: o } = await sb.from('payment_orders').select('id, amount, status').eq('id', orderId).maybeSingle();
  if (!o) return back(r, { ok: '0', orderId, msg: '주문을 찾지 못했어요.' });
  if (o.status === 'paid') return back(r, { ok: '1', orderId });
  // 결제 전에 서버가 정한 금액과 다르면 승인하지 않는다
  if (o.status !== 'ready' || o.amount !== amount) return back(r, { ok: '0', orderId, msg: '주문 금액이 맞지 않아요.' });

  const auth = 'Basic ' + btoa(Deno.env.get('TOSS_SECRET_KEY')! + ':');
  let res: Response;
  try {
    res = await fetch(`${TOSS}/v1/payments/confirm`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/json', 'Idempotency-Key': orderId },
      body: JSON.stringify({ paymentKey, orderId, amount }),
    });
  } catch (e) {
    // 승인 요청이 닿았는지 모른다: 주문은 그대로 두고(같은 주문으로 다시 승인하면 토스가 같은 결과를 준다) 다시 하게 한다
    console.error('toss confirm network', e);
    return back(r, { ok: '0', orderId, msg: '결제 확인이 늦어지고 있어요. 잠시 뒤 앱에서 결제 상태를 확인해 주세요.' });
  }
  const pay = await res.json().catch(() => ({}));
  if (!res.ok || pay?.status !== 'DONE') {
    console.error('toss confirm', res.status, JSON.stringify(pay));
    await sb.rpc('fail_payment', { p_order: orderId, p_code: pay?.code ?? String(res.status), p_message: pay?.message ?? '' });
    return back(r, { ok: '0', orderId, msg: pay?.message ?? '결제 승인에 실패했어요.' });
  }

  const { error } = await sb.rpc('finish_payment', {
    p_order: orderId, p_payment_key: paymentKey, p_amount: amount, p_method: pay.method ?? '카드', p_approved_at: pay.approvedAt ?? new Date().toISOString(),
  });
  if (error) {
    // 돈은 나갔는데 기록을 못 남겼으면 바로 취소한다 (손님 돈이 묶이지 않게)
    console.error('finish_payment', error.message);
    let cancelled = false;
    try {
      const c = await fetch(`${TOSS}/v1/payments/${encodeURIComponent(paymentKey)}/cancel`, {
        method: 'POST',
        headers: { Authorization: auth, 'Content-Type': 'application/json', 'Idempotency-Key': 'cancel-' + orderId },
        body: JSON.stringify({ cancelReason: '주문 처리 실패로 자동 취소' }),
      });
      cancelled = c.ok;
      if (!c.ok) console.error('toss cancel', c.status, await c.text());
    } catch (e) {
      console.error('toss cancel', e);
    }
    // 취소까지 실패하면 운영자가 찾을 수 있게 따로 표시한다 (관리 페이지 · payment_orders.fail_code = CANCEL_FAILED)
    await sb.from('payment_orders').update({ status: 'failed', fail_code: cancelled ? 'FINISH_FAILED' : 'CANCEL_FAILED', fail_message: `${error.message} / ${paymentKey}`.slice(0, 200) }).eq('id', orderId).neq('status', 'paid');
    return back(r, {
      ok: '0', orderId,
      msg: cancelled ? '결제를 마무리하지 못해 바로 취소했어요. 다시 해 주세요.' : '결제를 마무리하지 못했어요. 맡김이 확인해 결제를 취소해 드릴게요.',
    });
  }
  return back(r, { ok: '1', orderId });
});
