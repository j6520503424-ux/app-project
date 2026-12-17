// 환불하기로 정해진 건(refunds.status = 'approved')을 토스페이먼츠에서 결제 취소하고 DB에 기록한다.
// 사장님 앱이 환불을 정한 뒤 부르고, pg_cron 으로 10분마다 불러도 된다. 여러 번 불려도 한 번만 취소한다
// (DB가 한 건씩 가져가고, 토스에는 환불 id 를 Idempotency-Key 로 보낸다).
//
// 금액: claim_refunds 가 '카드 등으로 낸 돈(cash)'과 '포인트(points)'로 나눠 준다. 토스에는 cash 만 취소하고,
//       포인트는 finish_refund 가 손님에게 돌려준다. cash 가 0이면 토스를 부르지 않는다.
// 실패: fail_refund → status 'failed'. 운영자가 원인을 본 뒤 SQL 편집기에서 decide_refund(id, 금액, null)로 다시 시도한다.
//
// Edge Functions → Secrets: TOSS_SECRET_KEY (pay-start·pay-confirm 과 같은 값)
// 배포: Verify JWT 켬 (앱 로그인이나 service role 로 부른다. 정해진 건만 처리하므로 누가 불러도 결과는 같다)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: 토스페이먼츠 실제 API)
const TOSS = Deno.env.get('TOSS_API_BASE') ?? 'https://api.tosspayments.com';

type Claim = { id: string; job_id: string; payment_key: string | null; cash: number; points: number; reason: string };
type TossCancel = { transactionKey?: string; cancelAmount?: number; canceledAt?: string };

Deno.serve(async () => {
  const secret = Deno.env.get('TOSS_SECRET_KEY');
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const { data, error } = await sb.rpc('claim_refunds', { p_limit: 20 });
  if (error) {
    console.error('claim_refunds', error.message);
    return Response.json({ error: '잠시 뒤에 다시 해 주세요.' }, { status: 500 });
  }
  const rows = (data ?? []) as Claim[];
  let done = 0;
  let failed = 0;

  for (const r of rows) {
    let key = '';
    let at = new Date().toISOString();
    if (r.cash > 0) {
      if (!secret || !r.payment_key) {
        await sb.rpc('fail_refund', { p_refund: r.id, p_message: !secret ? 'TOSS_SECRET_KEY 없음' : '결제 키 없음' });
        failed++;
        continue;
      }
      const res = await fetch(`${TOSS}/v1/payments/${encodeURIComponent(r.payment_key)}/cancel`, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + btoa(secret + ':'),
          'Content-Type': 'application/json',
          'Idempotency-Key': 'refund-' + r.id,
        },
        body: JSON.stringify({ cancelReason: `맡김 환불 · ${r.reason}`.slice(0, 200), cancelAmount: r.cash }),
      });
      const pay = await res.json().catch(() => ({}));
      const ok = res.ok && (pay?.status === 'CANCELED' || pay?.status === 'PARTIAL_CANCELED');
      if (!ok) {
        console.error('toss cancel', r.id, res.status, JSON.stringify(pay));
        await sb.rpc('fail_refund', { p_refund: r.id, p_message: `${pay?.code ?? res.status} ${pay?.message ?? ''}`.trim() });
        failed++;
        continue;
      }
      // 이번 취소 = 금액이 같은 마지막 취소 기록
      const cancels = (pay.cancels ?? []) as TossCancel[];
      const c = [...cancels].reverse().find((x) => x.cancelAmount === r.cash) ?? cancels[cancels.length - 1];
      key = c?.transactionKey ?? '';
      at = c?.canceledAt ?? at;
    }
    const fin = await sb.rpc('finish_refund', { p_refund: r.id, p_cancel_key: key, p_at: at });
    if (fin.error) {
      // 돈은 돌려줬는데 기록을 못 남김: 10분 뒤 다시 가져가서 같은 Idempotency-Key 로 부르면 토스가 같은 결과를 준다
      console.error('finish_refund', r.id, fin.error.message);
      failed++;
      continue;
    }
    done++;
  }

  // 손님·사장님 알림 보내기
  if (done) await sb.functions.invoke('notify-send', { body: {} }).catch(() => undefined);
  return Response.json({ claimed: rows.length, done, failed });
});
