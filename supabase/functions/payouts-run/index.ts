// 정산 묶기: 입금일(격주 수요일)이 된 결제를 가게별 한 줄(payouts)로 묶고, 1년 지난 포인트를 정리한다.
// 묶인 줄은 운영자가 토스페이먼츠 상점관리자 → 지급대행에서 보낸다 (payout_sheet 목록을 내려받아 올림).
// 지급대행 API 자동 송금은 토스와 지급대행 계약 뒤, 그쪽 문서(셀러 등록·지급 요청·암호화)대로 이 파일에 붙인다.
//
// Edge Functions → Secrets: CRON_SECRET (아무 긴 글자. 이 함수를 부를 때 x-cron-secret 헤더로 같이 보낸다)
// 배포: Verify JWT 끔 (대신 CRON_SECRET 로 확인)
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const want = Deno.env.get('CRON_SECRET');
  if (!want || req.headers.get('x-cron-secret') !== want) return new Response('forbidden', { status: 403 });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const built = await sb.rpc('build_payouts', {});
  const expired = await sb.rpc('expire_points', {});
  const { data: ready } = await sb.from('payouts').select('payout_on, amount, status').in('status', ['ready', 'held']);
  const sum = (s: string) => (ready ?? []).filter((x) => x.status === s).reduce((a, x) => a + x.amount, 0);
  return Response.json({
    built: built.data ?? 0,
    expiredUsers: expired.data ?? 0,
    readyCount: (ready ?? []).filter((x) => x.status === 'ready').length,
    readyAmount: sum('ready'),
    heldAmount: sum('held'),
    error: built.error?.message ?? expired.error?.message,
  });
});
