/**
 * Tạm dừng lớp / học sinh (cần cookie admin). Chủ sở hữu: Sếp. Luật: shared/pauses.ts.
 *
 * GET  /api/admin/pauses         → { pauses: Pause[], ready }   (ready=false: chưa chạy SQL 007)
 * POST /api/admin/pauses         { scope: 'all'|'classes'|'students', ids?, from, to|null, note? } → { created }
 * POST /api/admin/pauses/update  { id, to|null }  → đổi ngày cuối
 * POST /api/admin/pauses/end     { id }           → mở lại từ hôm nay (đợt chưa bắt đầu, hoặc bắt đầu hôm nay, thì xoá luôn)
 */
import type { Config } from '@netlify/functions';
import type { Pause } from '../../shared/types';
import { addDays, vnDate } from '../../shared/time';
import { requireAdmin } from '../lib/auth';
import { errorResponse, HttpError, json, readJson } from '../lib/http';
import { PAUSE_COLS, pausesMissing } from '../lib/pauses';
import { db, must } from '../lib/supabase';

/** Cho ghi lùi tối đa từng này ngày (em ốm mấy hôm rồi thầy mới ghi) */
const MAX_BACKDATE = 14;

function isDate(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
}
function needReady(err: { code?: string; message?: string } | null) {
  if (pausesMissing(err)) throw new HttpError(409, 'need_migration', 'Chưa chạy file SQL 007 trong Supabase nên chưa tạm dừng được.');
}
function cleanTo(to: unknown, from: string): string | null {
  if (to === null || to === undefined || to === '') return null;
  if (!isDate(to)) throw new HttpError(400, 'bad_input', 'Ngày cuối không hợp lệ');
  if (to < from) throw new HttpError(400, 'bad_input', 'Ngày cuối phải từ ngày bắt đầu trở đi');
  return to;
}

async function create(b: { scope?: string; ids?: unknown; from?: unknown; to?: unknown; note?: unknown }) {
  const today = vnDate(new Date());
  if (!isDate(b.from)) throw new HttpError(400, 'bad_input', 'Ngày bắt đầu không hợp lệ');
  if (b.from < addDays(today, -MAX_BACKDATE)) throw new HttpError(400, 'too_old', `Chỉ ghi lùi được tối đa ${MAX_BACKDATE} ngày`);
  const base = { from_date: b.from, to_date: cleanTo(b.to, b.from), note: String(b.note ?? '').trim().slice(0, 100) || null };
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.filter((x): x is string => typeof x === 'string'))] : [];
  let rows: object[];
  if (b.scope === 'all') rows = [{ ...base, class_id: null, student_id: null }];
  else if (b.scope === 'classes') rows = ids.map((class_id) => ({ ...base, class_id, student_id: null }));
  else if (b.scope === 'students') rows = ids.map((student_id) => ({ ...base, class_id: null, student_id }));
  else throw new HttpError(400, 'bad_input', 'scope không hợp lệ');
  if (!rows.length) throw new HttpError(400, 'bad_input', 'Chưa chọn lớp hoặc học sinh nào');
  const r = await db().from('pauses').insert(rows).select('id');
  needReady(r.error);
  return { created: (must(r) as unknown[]).length };
}

async function find(id: unknown): Promise<Pause> {
  if (typeof id !== 'string' || !id) throw new HttpError(400, 'bad_input', 'Thiếu id');
  const r = await db().from('pauses').select(PAUSE_COLS).eq('id', id).maybeSingle();
  needReady(r.error);
  const p = must(r) as Pause | null;
  if (!p) throw new HttpError(404, 'not_found', 'Không tìm thấy đợt dừng này');
  return p;
}

export default async (req: Request): Promise<Response> => {
  try {
    requireAdmin(req);
    const path = new URL(req.url).pathname;
    const today = vnDate(new Date());
    if (path === '/api/admin/pauses' && req.method === 'GET') {
      const r = await db().from('pauses').select(PAUSE_COLS).order('from_date', { ascending: false }).limit(500);
      if (pausesMissing(r.error)) return json({ pauses: [], ready: false });
      return json({ pauses: must(r) as Pause[], ready: true });
    }
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Phương thức không hỗ trợ');
    if (path === '/api/admin/pauses') return json(await create(await readJson(req)));
    const b = await readJson<{ id?: string; to?: string | null }>(req);
    const p = await find(b.id);
    if (p.to_date && p.to_date < today) throw new HttpError(409, 'ended', 'Đợt dừng này đã kết thúc, không đổi được nữa');
    if (path === '/api/admin/pauses/end') {
      if (p.from_date >= today) must(await db().from('pauses').delete().eq('id', p.id));
      else must(await db().from('pauses').update({ to_date: addDays(today, -1) }).eq('id', p.id));
      return json({ ok: true });
    }
    const to = cleanTo(b.to, p.from_date);
    if (to && to < today) throw new HttpError(400, 'bad_input', 'Ngày cuối phải từ hôm nay trở đi. Muốn mở lại ngay thì bấm "Mở lại ngay".');
    must(await db().from('pauses').update({ to_date: to }).eq('id', p.id));
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
};

export const config: Config = { path: ['/api/admin/pauses', '/api/admin/pauses/update', '/api/admin/pauses/end'] };
