// Supabase "Send SMS" 훅: 로그인 인증번호를 솔라피로 보낸다.
// 대시보드 → Edge Functions → Secrets 에 넣을 값 (채팅·코드에 적지 않는다)
//   SEND_SMS_HOOK_SECRET  Authentication → Hooks → Send SMS 에서 만든 비밀값 (v1,whsec_...)
//   SOLAPI_API_KEY        솔라피 API Key
//   SOLAPI_API_SECRET     솔라피 API Secret
//   SOLAPI_SENDER         솔라피에 등록한 발신번호 (숫자만, 예: 01012345678)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { Webhook } from 'npm:standardwebhooks@1.0.0';

type HookPayload = { user: { phone?: string }; sms: { otp: string } };

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`${k} 가 비어 있어요`);
  return v;
};

const fail = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { http_code: status, message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// 821012345678 / +821012345678 → 01012345678
const toLocal = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  return d.startsWith('82') ? '0' + d.slice(2) : d;
};

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// 솔라피 인증 헤더: HMAC-SHA256(secret, date + salt)
async function solapiAuth(apiKey: string, apiSecret: string) {
  const date = new Date().toISOString();
  const salt = crypto.randomUUID().replace(/-/g, '');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(apiSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(date + salt)));
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${sig}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return fail(405, 'POST만 받아요');
  const body = await req.text();

  let payload: HookPayload;
  try {
    const secret = env('SEND_SMS_HOOK_SECRET').replace('v1,whsec_', '');
    payload = new Webhook(secret).verify(body, Object.fromEntries(req.headers)) as HookPayload;
  } catch {
    return fail(401, '서명이 맞지 않아요');
  }

  const to = toLocal(payload.user.phone ?? '');
  if (!/^01\d{8,9}$/.test(to)) return fail(400, '국내 휴대폰 번호가 아니에요');

  // 한 번호에 1시간 5번 · 하루 10번까지 (문자 요금 폭탄 막기). SUPABASE_URL · SERVICE_ROLE_KEY 는 Supabase가 넣어 준다.
  try {
    const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const { data: ok, error } = await sb.rpc('otp_allow', { p_phone: to });
    if (error) throw error;
    if (!ok) return fail(429, '인증번호를 너무 자주 요청했어요. 잠시 뒤에 다시 해 주세요.');
  } catch (e) {
    console.error('otp_allow', e);
    return fail(503, '잠시 뒤에 다시 해 주세요.');
  }

  try {
    const res = await fetch('https://api.solapi.com/messages/v4/send', {
      method: 'POST',
      headers: {
        Authorization: await solapiAuth(env('SOLAPI_API_KEY'), env('SOLAPI_API_SECRET')),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: { to, from: env('SOLAPI_SENDER'), text: `[맡김] 인증번호 [${payload.sms.otp}]를 입력해 주세요.` },
      }),
    });
    if (!res.ok) {
      console.error('solapi', res.status, await res.text());
      return fail(502, '문자를 보내지 못했어요');
    }
  } catch (e) {
    console.error('solapi', e);
    return fail(502, '문자 업체에 연결하지 못했어요');
  }

  return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
});
