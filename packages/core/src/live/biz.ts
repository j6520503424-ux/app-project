import type { Booking } from '../biz/booking';
import type { Review } from '../biz/reviews';
import type { BizStore, Notes } from '../biz/store';
import type { ShopStats } from '../biz/tier';
import type { AddressHit, Job, Shop } from '../biz/types';
import { newId, isUuid } from '../id';
import { createFiles, kickNotify, kickRefund } from './files';
import { check, JOB_SELECT, SHOP_SELECT, toBooking, toJobs, toQuotes, toReview, toShop, type BlockRow, type BookingRow, type JobRow, type QuoteRow, type ReviewRow, type Sb, type ShopRow } from './rows';

/**
 * 사장님 앱 저장소 (실제 서버). 폰 안 저장소(createLocalBizStore)와 같은 모양이라 화면은 그대로 쓴다.
 * 앱은 '맡은 일 전체'를 저장하므로, 서버에 이미 있는 것과 비교해 새로 생긴 사진·추가 작업·기록만 보낸다.
 * 결제·손님 동의·예약 상태 규칙은 서버(DB 함수·트리거)가 정하고, 여기서는 그대로 따른다.
 */
export function createSupabaseBizStore(sb: Sb): BizStore {
  const files = createFiles(sb);
  /** 서버에서 마지막으로 본 맡은 일: 무엇이 새로 생겼는지 비교용 */
  const seen = new Map<string, { photos: Set<string>; extras: Set<string>; events: number; stage: number }>();
  const remember = (j: Job) => seen.set(j.id, { photos: new Set(j.photos.map((p) => p.id)), extras: new Set(j.extras.map((x) => x.id)), events: j.events.length, stage: j.stage });
  let shopIdKnown: string | null = null;
  /** 좌표를 찾은 주소 (같은 주소면 다시 찾지 않는다) */
  let locatedFor: string | null = null;
  /** 저장한 주소로 서버가 좌표를 찾는다. 실패해도 가게 저장은 그대로 (운영자가 다시 찾을 수 있다). */
  const locate = (address: string) => {
    if (locatedFor === address) return;
    locatedFor = address;
    sb.functions.invoke('geo', { body: { action: 'shop' } }).then(
      (r) => { if (r.error || !(r.data as { located?: boolean } | null)?.located) locatedFor = null; },
      () => { locatedFor = null; },
    );
  };

  const listJobs = async (shopId: string) => {
    const rows = check(await sb.from('jobs').select(JOB_SELECT).eq('shop_id', shopId).order('created_at', { ascending: false }).limit(500)) as unknown as JobRow[];
    const jobs = await toJobs(rows, files);
    jobs.forEach(remember);
    return jobs;
  };

  return {
    live: true,
    refreshMs: 20000,
    async searchAddress(q) {
      const { data, error } = await sb.functions.invoke('geo', { body: { action: 'search', q } });
      if (error) {
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        const m = (body as { message?: string } | null)?.message;
        throw new Error(m && /[가-힣]/.test(m) ? m : '주소를 찾지 못했어요. 주소를 직접 적어 주세요.');
      }
      return ((data as { hits?: AddressHit[] } | null)?.hits ?? []).slice(0, 10);
    },
    async getShop(ownerId) {
      const row = check(await sb.from('shops').select(SHOP_SELECT + ', shop_payout_accounts(*)').eq('owner_id', ownerId).maybeSingle()) as unknown as ShopRow | null;
      if (!row) return null;
      shopIdKnown = row.id;
      if (row.lat != null) locatedFor = row.address;
      const blocks = check(await sb.from('shop_blocks').select('*').eq('shop_id', row.id)) as BlockRow[];
      const shop = toShop(row, files, blocks);
      const acc = Array.isArray(row.shop_payout_accounts) ? row.shop_payout_accounts[0] : row.shop_payout_accounts;
      if (acc?.bankbook_path) {
        const u = await files.urls('owner-docs', [acc.bankbook_path]);
        shop.bankAccount.bankbookUri = u[acc.bankbook_path];
      }
      return shop;
    },

    async saveShop(shop: Shop) {
      const { data: auth } = await sb.auth.getUser();
      const uid = auth.user?.id;
      if (!uid) throw new Error('다시 로그인해 주세요.');
      const info = {
        industry: shop.industry, name: shop.name, phone: shop.phone, address: shop.address,
        address_detail: shop.addressDetail, biz_no: shop.bizNo, owner_name: shop.ownerName,
      };
      if (shopIdKnown !== shop.id) {
        const id = isUuid(shop.id) ? shop.id : newId();
        if (id !== shop.id) throw new Error('가게 id 모양이 맞지 않아요.');
        check(await sb.from('shops').insert({ id, owner_id: uid, ...info }));
        shopIdKnown = id;
      } else check(await sb.from('shops').update(info).eq('id', shop.id));
      locate(shop.address);

      // 정산 계좌 + 통장 사본
      const a = shop.bankAccount;
      if (a.bank && a.account && a.holder) {
        const bankbook_path = a.bankbookUri ? await files.put('owner-docs', `${uid}/bankbook-${Date.now()}`, a.bankbookUri) : null;
        check(await sb.from('shop_payout_accounts').upsert({ shop_id: shop.id, bank: a.bank, account: a.account, holder: a.holder, ...(bankbook_path ? { bankbook_path } : {}) }));
      }

      const p = shop.profile;
      if (!p) return;
      const pub = async (uri: string | undefined, name: string) => (uri ? await files.put('shop-public', `${uid}/${name}-${newId()}`, uri) : null);
      const b = p.booking;
      check(
        await sb
          .from('shops')
          .update({
            intro: p.intro, tags: p.tags.slice(0, 5), notice: p.notice, hours: p.hours,
            cover_path: await pub(p.coverUri, 'cover'), logo_path: await pub(p.logoUri, 'logo'),
            booking_auto: true, booking_slot: b.slot, booking_capacity: Math.min(10, Math.max(1, b.capacity)), booking_days: b.days,
            booking_seats: (b.seats ?? []).map((x) => ({ id: x.id, name: x.name, count: x.count, day_cap: x.dayCap ?? null })), booking_buffer: b.buffer ?? 0,
            booking_break_from: b.breakFrom || null, booking_break_to: b.breakTo || null, booking_reply_hours: b.replyHours,
            booking_remind_day_before: b.remindDayBefore, booking_remind_hour_before: b.remindHourBefore, booking_noshow_guard: b.noshowGuard,
            quote_on: p.quote ?? null,
          })
          .eq('id', shop.id),
      );

      // 가격표·작업 사진·막은 시간: 서버에 있는 것과 맞춘다
      const [menuNow, galNow, blkNow] = await Promise.all([
        sb.from('shop_menu').select('id').eq('shop_id', shop.id),
        sb.from('shop_gallery').select('id').eq('shop_id', shop.id),
        sb.from('shop_blocks').select('id').eq('shop_id', shop.id),
      ]);
      const ids = (r: { data: { id: string }[] | null }) => new Set((r.data ?? []).map((x) => x.id));
      const menuIds = ids(menuNow);
      const galIds = ids(galNow);
      const blkIds = ids(blkNow);

      const menu = p.menu.map((m, i) => ({ id: isUuid(m.id) ? m.id : newId(), shop_id: shop.id, name: m.name, price: m.price, price_from: m.from, minutes: m.minutes, note: m.note, sort: i, seat: m.seat ?? null, drop_off: !!m.drop, ready_days: m.drop ? (m.readyDays ?? 0) : 0 }));
      const goneMenu = [...menuIds].filter((id) => !menu.some((m) => m.id === id));
      if (goneMenu.length) check(await sb.from('shop_menu').delete().in('id', goneMenu));
      if (menu.length) check(await sb.from('shop_menu').upsert(menu));

      const gallery: { id: string; shop_id: string; path: string; caption: string; sort: number }[] = [];
      for (const [i, g] of p.gallery.entries()) {
        const id = isUuid(g.id) ? g.id : newId();
        gallery.push({ id, shop_id: shop.id, path: (await pub(g.uri, 'g')) ?? '', caption: g.caption.slice(0, 40), sort: i });
      }
      const goneGal = [...galIds].filter((id) => !gallery.some((g) => g.id === id));
      if (goneGal.length) check(await sb.from('shop_gallery').delete().in('id', goneGal));
      if (gallery.length) check(await sb.from('shop_gallery').upsert(gallery.filter((g) => g.path)));

      const blocks = p.blocks.map((k) => ({ id: isUuid(k.id) ? k.id : newId(), shop_id: shop.id, date: k.date, from_time: k.from || null, to_time: k.to || null, reason: k.reason.slice(0, 40) }));
      const goneBlk = [...blkIds].filter((id) => !blocks.some((k) => k.id === id));
      if (goneBlk.length) check(await sb.from('shop_blocks').delete().in('id', goneBlk));
      const newBlk = blocks.filter((k) => !blkIds.has(k.id));
      if (newBlk.length) check(await sb.from('shop_blocks').insert(newBlk));
    },

    listJobs,

    async listQuotes(shopId) {
      const rows = check(await sb.from('quotes').select('*').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(300)) as QuoteRow[];
      return toQuotes(rows, files);
    },
    async saveQuote() {
      throw new Error('견적은 서버 함수로 바꿔요.');
    },
    async quoteVisit(id, date, time, note) {
      check(await sb.rpc('quote_visit', { p_quote: id, p_date: date, p_time: time, p_note: note.trim() }));
      kickNotify(sb);
    },
    async quoteSend(id, d) {
      const items = d.items.map((l) => ({ name: l.name.trim(), amount: l.amount })).filter((l) => l.name);
      const total = check(
        await sb.rpc('quote_send', { p_quote: id, p_items: items, p_start: d.startDate || null, p_days: d.days || null, p_valid_days: d.validDays, p_note: d.note.trim() }),
      ) as number;
      kickNotify(sb);
      return total;
    },
    async quoteClose(id, reason) {
      check(await sb.rpc('quote_close', { p_quote: id, p_reason: reason.trim() }));
      kickNotify(sb);
    },

    async saveJob(job) {
      const was = seen.get(job.id);
      if (!was) {
        check(
          await sb.from('jobs').insert({
            id: job.id, shop_id: job.shopId, customer_phone: job.customerPhone, item: job.item, service: job.service,
            base_price: job.basePrice, note: job.note, stage: Math.min(job.stage, 3), ready_by: job.readyBy ?? null,
          }),
        );
      } else {
        // 결제된 일(4단계)은 서버만 바꾼다: 단계는 보내지 않는다. 금액은 접수 기록을 보낸 뒤 서버가 막는다.
        const was0 = was.stage === 0;
        check(
          await sb
            .from('jobs')
            .update({
              item: job.item, service: job.service, note: job.note, updated_at: new Date().toISOString(), ready_by: job.readyBy ?? null,
              ...(was0 ? { base_price: job.basePrice } : {}),
              ...(job.stage <= 3 ? { stage: job.stage } : {}),
            })
            .eq('id', job.id),
        );
      }
      const base = `${job.shopId}/${job.id}`;
      const photos = job.photos.filter((p) => !was?.photos.has(p.id));
      for (const p of photos) {
        const path = await files.put('job-photos', `${base}/${p.id}`, p.uri);
        check(await sb.from('job_photos').insert({ id: p.id, job_id: job.id, kind: p.kind, path }));
      }
      for (const x of job.extras.filter((e) => !was?.extras.has(e.id))) {
        const photo_path = x.photoUri ? await files.put('job-photos', `${base}/x-${x.id}`, x.photoUri) : null;
        check(await sb.from('job_extras').insert({ id: x.id, job_id: job.id, title: x.title, amount: x.amount, reason: x.reason, alt: x.alt, photo_path, status: 'pending' }));
      }
      // 처음 만든 일이면 첫 기록부터, 아니면 새로 붙은 기록만
      const evs = job.events.slice(was ? was.events : 0);
      if (evs.length) check(await sb.from('job_events').insert(evs.map((e) => ({ job_id: job.id, text: e.text }))));
      remember(job);
      kickNotify(sb);
    },

    async listBookings(shopId) {
      const rows = check(await sb.from('bookings').select('*').eq('shop_id', shopId).order('date', { ascending: false }).limit(500)) as BookingRow[];
      return rows.map((r) => toBooking(r));
    },

    async saveBooking(b: Booking) {
      check(
        await sb
          .from('bookings')
          .update({ status: b.status, proposed_date: b.proposed?.date ?? null, proposed_time: b.proposed?.time ?? null, reason: b.reason ?? null })
          .eq('id', b.id),
      );
      kickNotify(sb);
    },

    async answerRefund(refundId, action, amount, note) {
      check(await sb.rpc('answer_refund', { p_refund: refundId, p_action: action, p_amount: amount, p_note: note.trim() }));
      kickNotify(sb);
      if (action === 'refund') kickRefund(sb);
    },
    async ownerRefund(jobId, amount, reason) {
      check(await sb.rpc('owner_refund', { p_job: jobId, p_amount: amount, p_reason: reason.trim() }));
      kickNotify(sb);
      kickRefund(sb);
    },

    async dropWalkIn(job: Job) {
      check(await sb.rpc('drop_walk_in', { p_job: job.id }));
    },
    async remindPay(jobId: string) {
      check(await sb.rpc('remind_payment', { p_job: jobId }));
      kickNotify(sb);
    },
    async closeOffline(jobId: string) {
      check(await sb.rpc('close_offline', { p_job: jobId }));
    },
    async withdrawExtra(extraId: string) {
      check(await sb.rpc('withdraw_extra', { p_extra: extraId }));
    },

    async checkIn(bookingId: string) {
      const id = check(await sb.rpc('check_in_booking', { p_booking: bookingId })) as string;
      kickNotify(sb);
      return id;
    },

    async getNotes(shopId) {
      const rows = check(await sb.from('customer_notes').select('customer_phone, memo').eq('shop_id', shopId)) as { customer_phone: string; memo: string }[];
      const out: Notes = {};
      for (const r of rows) out[r.customer_phone] = r.memo;
      return out;
    },
    async saveNote(shopId, phone, memo) {
      const v = memo.trim().slice(0, 200);
      if (v) check(await sb.from('customer_notes').upsert({ shop_id: shopId, customer_phone: phone, memo: v, updated_at: new Date().toISOString() }));
      else check(await sb.from('customer_notes').delete().eq('shop_id', shopId).eq('customer_phone', phone));
    },

    async listReviews(shopId) {
      const rows = check(await sb.from('reviews').select('*, jobs(customer_phone)').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(500)) as unknown as ReviewRow[];
      return rows.map((r) => toReview(r, files));
    },
    async saveReview(r: Review) {
      check(await sb.from('reviews').update({ reply: r.reply?.text ?? null, report_reason: r.report?.reason ?? null }).eq('id', r.id));
    },

    async stats(shopId) {
      const rows = check(await sb.rpc('shop_stats', { p_shop: shopId })) as { regulars: number; reviews: number }[];
      const st: ShopStats = rows?.[0] ?? { regulars: 0, reviews: 0 };
      // 사전 신청 혜택·창립 가게 (15·16번 SQL 전이면 함수가 없거나 칸이 적어 그냥 넘어간다)
      const pr = await sb.rpc('shop_promo', { p_shop: shopId });
      const p = (pr.data as { rate: number; until: string | null; why: string | null; founding_no?: number | null; years?: number | null }[] | null)?.[0];
      return p ? { ...st, promo: { rate: Number(p.rate), until: p.until ?? undefined, why: p.why ?? undefined, founding: p.founding_no ?? undefined, years: p.years ?? undefined } } : st;
    },
  };
}
