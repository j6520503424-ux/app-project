// 회원 탈퇴. 앱의 "회원 탈퇴"가 부른다.
// 1) 로그인한 본인인지 확인 → 2) delete_account(uid): 탈퇴할 수 없는 이유가 있으면 그 말을 그대로 돌려주고,
//    아니면 개인정보를 지우고 지울 파일 목록을 준다 → 3) 파일 지우기 → 4) 로그인 계정 soft delete
//    (Supabase 가 번호·메일·로그인 연결을 지우고 다시 로그인할 수 없게 한다. 같은 번호로 새로 가입할 수 있다).
// 중간에 실패해도 다시 부르면 이어서 끝난다 (1~2단계는 여러 번 해도 결과가 같다).
//
// SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 알아서 넣어 준다.
// 배포: Verify JWT 켬 (로그인한 사람만)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { message: 'POST만 받아요' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const me = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: who } = await me.auth.getUser();
  const uid = who.user?.id;
  if (!uid) return json(401, { message: '다시 로그인해 주세요.' });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await admin.rpc('delete_account', { p_uid: uid });
  if (error) {
    // DB 가 알려 준 한국어 이유(남은 예약 등)는 그대로, 나머지는 일반 문구로
    const m = /[가-힣]/.test(error.message) ? error.message : '탈퇴를 끝내지 못했어요. 잠시 뒤에 다시 해 주세요.';
    if (!/[가-힣]/.test(error.message)) console.error('delete_account', uid, error.message);
    return json(400, { message: m });
  }

  const files = ((data as { files?: { bucket: string; path: string }[] })?.files ?? []).filter((f) => f.bucket && f.path);
  const byBucket = new Map<string, string[]>();
  for (const f of files) byBucket.set(f.bucket, [...(byBucket.get(f.bucket) ?? []), f.path]);
  for (const [bucket, paths] of byBucket) {
    for (let i = 0; i < paths.length; i += 100) {
      const { error: e } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (e) console.error('storage remove', bucket, e.message);
    }
  }

  const { error: e2 } = await admin.auth.admin.deleteUser(uid, true);
  if (e2) {
    console.error('auth delete', uid, e2.message);
    return json(500, { message: '탈퇴를 끝내지 못했어요. 잠시 뒤에 다시 해 주세요.' });
  }
  return json(200, { ok: true });
});
