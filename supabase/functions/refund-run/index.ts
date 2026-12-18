// 환불하기로 정해진 건(refunds.status = 'approved')을 나이스페이에서 결제 취소하고 DB에 기록한다.
// 사장님 앱이 환불을 정한 뒤 부르고, pg_cron 으로 10분마다 불러도 된다. 여러 번 불려도 한 번만 취소한다:
// DB가 한 건씩 가져가고, 취소 사유 앞에 환불 표시([R:환불id 앞 8자])를 붙인다. 부르기 전에 결제 내역을 조회해서
// 같은 표시가 이미 있으면(지난번에 돈은 돌려줬는데 기록을 못 남긴 경우) 다시 취소하지 않고 그 기록을 쓴다.
//
// 금액: claim_refunds 가 '카드 등으로 낸 돈(cash)'과 '포인트(points)'로 나눠 준다. 나이스페이에는 cash 만 (부분)취소하고,
//       포인트는 finish_refund 가 손님에게 돌려준다. cash 가 0이면 나이스페이를 부르지 않는다.
// 실패: fail_refund → status 'failed'. 운영자가 원인을 본 뒤 SQL 편집기에서 decide_refund(id, 금액, null)로 다시 시도한다.
//
// Edge Functions → Secrets: NICE_CLIENT_KEY · NICE_SECRET_KEY (pay-start·pay-confirm 과 같은 값), NICE_SANDBOX (시험할 때만 1)
// 배포: Verify JWT 켬 (앱 로그인이나 service role 로 부른다. 정해진 건만 처리하므로 누가 불러도 결과는 같다)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: NICE_SANDBOX=1 이면 샌드박스, 아니면 실제 API)
const NICE = Deno.env.get('NICE_API_BASE') ?? (Deno.env.get('NICE_SANDBOX') === '1' ? 'https://sandbox-api.nicepay.co.kr' : 'https://api.nicepay.co.kr');

type Claim = { id: string; job_id: string; payment_key: string | null; cash: number; points: number; reason: string };
type NiceCancel = { tid?: string; amount?: number; cancelledAt?: string; reason?: string };

/** 나이스페이 취소 사유는 100바이트까지 (한글 2바이트로 셈) */
function cut(s: string, max = 96) {
  let out = '';
  let n = 0;
  for (const ch of s) {
    const w = ch.charCodeAt(0) < 128 ? 1 : 2;
    if (n + w > max) break;
    out += ch;
    n += w;
  }
  return out;
}

Deno.serve(async () => {
  const ck = Deno.env.get('NICE_CLIENT_KEY');
  const sk = Deno.env.get('NICE_SECRET_KEY');
  const auth = 'Basic ' + btoa(`${ck}:${sk}`);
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
      if (!ck || !sk || !r.payment_key) {
        await sb.rpc('fail_refund', { p_refund: r.id, p_message: !ck || !sk ? 'NICE 키 없음' : '결제 키 없음' });
        failed++;
        continue;
      }
      const tid = encodeURIComponent(r.payment_key);
      const mark = `[R:${r.id.slice(0, 8)}]`;
      try {
        // 1) 이미 취소했는지 결제 내역에서 찾는다
        const look = await fetch(`${NICE}/v1/payments/${tid}`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(20000) });
        const lj = await look.json().catch(() => ({}));
        let c = ((lj?.cancels ?? []) as NiceCancel[]).find((x) => (x.reason ?? '').startsWith(mark));
        if (!c) {
          // 2) 없으면 이번 금액만 (부분)취소
          const res = await fetch(`${NICE}/v1/payments/${tid}/cancel`, {
            method: 'POST',
            headers: { Authorization: auth, 'Content-Type': 'application/json;charset=utf-8' },
            body: JSON.stringify({ reason: cut(`${mark} 맡김 환불 · ${r.reason}`), orderId: 'refund-' + r.id, cancelAmt: r.cash }),
            signal: AbortSignal.timeout(25000),
          });
          const pay = await res.json().catch(() => ({}));
          if (!res.ok || !['0000', '2001', '2211'].includes(String(pay?.resultCode))) {
            console.error('nice cancel', r.id, res.status, JSON.stringify(pay));
            await sb.rpc('fail_refund', { p_refund: r.id, p_message: `${pay?.resultCode ?? res.status} ${pay?.resultMsg ?? ''}`.trim().slice(0, 200) });
            failed++;
            continue;
          }
          const cancels = (pay.cancels ?? []) as NiceCancel[];
          c = cancels.find((x) => x.tid && x.tid === pay.cancelledTid) ?? { tid: pay.cancelledTid, cancelledAt: pay.cancelledAt };
        }
        key = c?.tid ?? '';
        at = c?.cancelledAt && c.cancelledAt !== '0' ? c.cancelledAt : at;
      } catch (e) {
        // 응답을 못 받음: 취소됐을 수도 있다. 실패로 두지 않는다 → 10분 뒤 claim_refunds 가 다시 가져가면 1)에서 찾아낸다
        console.error('nice cancel network', r.id, e);
        failed++;
        continue;
      }
    }
    const fin = await sb.rpc('finish_refund', { p_refund: r.id, p_cancel_key: key, p_at: at });
    if (fin.error) {
      // 돈은 돌려줬는데 기록을 못 남김: 10분 뒤 다시 가져가면 1)에서 지난번 취소를 찾아 기록만 남긴다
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
