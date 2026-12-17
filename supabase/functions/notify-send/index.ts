// 쌓인 알림(notify_queue)을 솔라피로 보낸다. 알림톡 템플릿이 있으면 알림톡, 없거나 실패하면 문자(SMS·LMS).
// 앱이 일을 바꾼 뒤 부르고, pg_cron 으로 1분마다 불러도 된다 (README 참고). 여러 번 불려도 한 번만 보낸다.
//
// Edge Functions → Secrets (채팅·코드에 적지 않는다)
//   SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_SENDER   (send-sms 와 같은 값)
//   SOLAPI_PFID        (선택) 카카오 채널을 솔라피에 연결하면 나오는 pfId
//   SOLAPI_TEMPLATES   (선택) 알림 종류별 승인된 템플릿 id. 예: {"job_done":"KA01TP…","extra_request":"KA01TP…"}
//                       템플릿 문구의 변수는 #{shop} #{item} #{amount} #{title} #{when} #{service} #{payout} #{payout_on}
// 배포: Verify JWT 켬 (앱 로그인이나 service role 로 부른다)
import { createClient } from 'npm:@supabase/supabase-js@2';

// 시험용으로만 바꾼다 (기본: 솔라피 실제 API)
const SOLAPI = Deno.env.get('SOLAPI_API_BASE') ?? 'https://api.solapi.com';

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function solapiAuth(apiKey: string, apiSecret: string) {
  const date = new Date().toISOString();
  const salt = crypto.randomUUID().replace(/-/g, '');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(apiSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(date + salt)));
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${sig}`;
}

type Row = { id: number; to_phone: string; kind: string; text: string; vars: Record<string, string> };

Deno.serve(async () => {
  const key = Deno.env.get('SOLAPI_API_KEY');
  const sec = Deno.env.get('SOLAPI_API_SECRET');
  const from = Deno.env.get('SOLAPI_SENDER');
  if (!key || !sec || !from) return Response.json({ sent: 0, message: '솔라피 키가 아직 없어요' });
  const pfId = Deno.env.get('SOLAPI_PFID') ?? '';
  let templates: Record<string, string> = {};
  try {
    templates = JSON.parse(Deno.env.get('SOLAPI_TEMPLATES') ?? '{}');
  } catch {
    console.error('SOLAPI_TEMPLATES 가 JSON 이 아니에요');
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc('notify_due', { p_limit: 50 });
  if (error) {
    console.error('notify_due', error.message);
    return Response.json({ sent: 0, message: '잠시 뒤에 다시 해 주세요.' }, { status: 500 });
  }

  let sent = 0;
  for (const m of (data ?? []) as Row[]) {
    const tpl = templates[m.kind];
    const message: Record<string, unknown> = { to: m.to_phone, from, text: m.text };
    if (pfId && tpl) {
      const variables: Record<string, string> = {};
      for (const [k, v] of Object.entries(m.vars ?? {})) variables[`#{${k}}`] = String(v);
      // 알림톡이 안 가면 같은 내용을 문자로 (disableSms: false)
      message.kakaoOptions = { pfId, templateId: tpl, variables, disableSms: false };
    }
    try {
      const res = await fetch(`${SOLAPI}/messages/v4/send`, {
        method: 'POST',
        headers: { Authorization: await solapiAuth(key, sec), 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      if (res.ok) {
        await sb.from('notify_queue').update({ sent_at: new Date().toISOString(), error: null }).eq('id', m.id);
        sent++;
      } else {
        await sb.from('notify_queue').update({ error: `${res.status} ${(await res.text()).slice(0, 300)}` }).eq('id', m.id);
      }
    } catch (e) {
      await sb.from('notify_queue').update({ error: String(e).slice(0, 300) }).eq('id', m.id);
    }
  }
  return Response.json({ sent });
});
