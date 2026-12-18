import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * 사진 올리기·보여 주기. 앱 화면은 늘 보여 줄 수 있는 주소(uri)만 다루고,
 * 서버에는 저장소 경로(path)만 저장한다. 둘을 오가는 표를 여기서 들고 있는다.
 *  - 공개 버킷(shop-public, review-photos): 공개 주소
 *  - 비공개 버킷(job-photos, owner-docs): 하루짜리 서명 주소 (만료 전에 다시 받는다)
 */
export type Bucket = 'shop-public' | 'review-photos' | 'job-photos' | 'owner-docs' | 'quote-photos' | 'chat-photos';
const PUBLIC: Bucket[] = ['shop-public', 'review-photos'];
const DAY = 86400;

export function createFiles(sb: SupabaseClient) {
  /** uri → { bucket, path } : 이미 서버에 있는 사진인지 알아보는 표 */
  const known = new Map<string, { bucket: Bucket; path: string }>();
  /** bucket/path → 서명 주소와 만료 시각 */
  const signed = new Map<string, { url: string; until: number }>();

  const remember = (bucket: Bucket, path: string, url: string) => {
    known.set(url, { bucket, path });
    return url;
  };

  const typeOf = (uri: string, blobType?: string) => {
    if (blobType && blobType.startsWith('image/')) return blobType;
    const m = /^data:([^;,]+)/.exec(uri);
    if (m) return m[1];
    if (/\.png(\?|$)/i.test(uri)) return 'image/png';
    if (/\.webp(\?|$)/i.test(uri)) return 'image/webp';
    if (/\.heic(\?|$)/i.test(uri)) return 'image/heic';
    return 'image/jpeg';
  };
  const extOf = (type: string) => ({ 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic' })[type] ?? 'jpg';

  return {
    /** 공개 버킷의 경로 → 공개 주소 (바로) */
    urlNow(bucket: 'shop-public' | 'review-photos', path: string) {
      return remember(bucket, path, sb.storage.from(bucket).getPublicUrl(path).data.publicUrl);
    },
    /** 서버 경로 → 화면에 쓸 주소 (여러 장 한 번에) */
    async urls(bucket: Bucket, paths: (string | null | undefined)[]): Promise<Record<string, string>> {
      const out: Record<string, string> = {};
      const list = [...new Set(paths.filter((p): p is string => !!p))];
      if (PUBLIC.includes(bucket)) {
        for (const p of list) out[p] = remember(bucket, p, sb.storage.from(bucket).getPublicUrl(p).data.publicUrl);
        return out;
      }
      const soon = Date.now() + 3600_000;
      const need: string[] = [];
      for (const p of list) {
        const c = signed.get(bucket + '/' + p);
        if (c && c.until > soon) out[p] = c.url;
        else need.push(p);
      }
      for (let i = 0; i < need.length; i += 100) {
        const part = need.slice(i, i + 100);
        const { data } = await sb.storage.from(bucket).createSignedUrls(part, DAY);
        for (const r of data ?? []) {
          if (!r.path || !r.signedUrl) continue;
          signed.set(bucket + '/' + r.path, { url: r.signedUrl, until: Date.now() + DAY * 1000 });
          out[r.path] = remember(bucket, r.path, r.signedUrl);
        }
      }
      return out;
    },
    /** 이미 서버에 있는 사진이면 그 경로 */
    pathOf(uri: string | undefined, bucket?: Bucket) {
      const k = uri ? known.get(uri) : undefined;
      return k && (!bucket || k.bucket === bucket) ? k.path : undefined;
    },
    /**
     * 화면의 사진(폰 안 파일·웹 blob·data:)을 올리고 경로를 돌려준다. 이미 올린 것이면 그대로.
     * name: 확장자 없는 파일 경로 (예: '<가게>/<일>/<사진 id>')
     */
    async put(bucket: Bucket, name: string, uri: string): Promise<string> {
      const have = this.pathOf(uri, bucket);
      if (have) return have;
      const res = await fetch(uri);
      if (!res.ok && res.status !== 0) throw new Error('사진을 읽지 못했어요.');
      const body = await res.arrayBuffer();
      const contentType = typeOf(uri, res.headers.get('content-type') ?? undefined);
      const path = `${name}.${extOf(contentType)}`;
      const { error } = await sb.storage.from(bucket).upload(path, body, { contentType, upsert: true });
      if (error) throw new Error('사진을 올리지 못했어요. 인터넷 연결을 확인해 주세요.');
      known.set(uri, { bucket, path });
      return path;
    },
  };
}

export type Files = ReturnType<typeof createFiles>;

/** 서버 알림 보내기 (쌓인 문자·알림톡). 실패해도 앱 동작은 그대로 — 1분마다 도는 예약 작업이 다시 보낸다. */
export function kickNotify(sb: SupabaseClient) {
  void sb.functions.invoke('notify-send', { body: {} }).catch(() => undefined);
}

/** 환불하기로 정한 뒤: 결제 취소를 바로 돌린다 (끝나면 알림도 보낸다) */
export function kickRefund(sb: SupabaseClient) {
  void sb.functions.invoke('refund-run', { body: {} }).catch(() => undefined);
}
