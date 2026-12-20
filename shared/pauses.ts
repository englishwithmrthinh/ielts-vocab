/**
 * Tạm dừng (đóng băng) theo khoảng ngày cho cả trung tâm, một lớp, hoặc một học sinh (bảng pauses, migration 007).
 * Hàm thuần — không đụng database. Chủ sở hữu: Sếp.
 *
 * Trong khoảng dừng [from_date, to_date] (tính cả 2 đầu, to_date null = đến khi thầy mở lại):
 *   1. Mốc có ngày nằm trong khoảng dừng → như mốc Nghỉ của riêng em đó: không có bài, không nợ, không tính chuyên cần.
 *   2. Bài nợ TỪ TRƯỚC vẫn còn nợ, nhưng các ngày dừng không tính là ngày trễ. Cách làm: dời hạn thêm đúng số ngày dừng đã trôi qua.
 *   3. Mốc ngay sau khoảng dừng: không mở sớm trong lúc dừng.
 *   4. Từ đến hạn ôn không mất: due_idx giữ nguyên nên tự dồn vào bài đầu tiên sau khi mở lại (mỗi bài tối đa 40 câu).
 * Bài ĐÃ NỘP giữ nguyên, kể cả mốc trong khoảng dừng.
 */
import type { ISODate, ISODateTime, Pause } from './types';
import { addDays, daysBetween, vnDate, vnStartOfDay } from './time';

type Range = Pick<Pause, 'from_date' | 'to_date'>;
const FOREVER = '9999-12-31';

/** Các khoảng dừng áp dụng cho một học sinh: của em, của lớp em, và của cả trung tâm */
export function pausesFor(student: { id: string; class_id: string | null }, all: Pause[]): Pause[] {
  return all.filter((p) =>
    p.student_id ? p.student_id === student.id : p.class_id ? p.class_id === student.class_id : true);
}

/** Gộp các khoảng chồng nhau hoặc liền ngày nhau */
export function mergeRanges(list: Range[]): { from: ISODate; to: ISODate }[] {
  const out: { from: ISODate; to: ISODate }[] = [];
  const sorted = list.map((p) => ({ from: p.from_date, to: p.to_date ?? FOREVER }))
    .filter((r) => r.from <= r.to)
    .sort((a, b) => a.from.localeCompare(b.from));
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && (last.to === FOREVER || r.from <= addDays(last.to, 1))) {
      if (r.to > last.to) last.to = r.to;
    } else out.push({ ...r });
  }
  return out;
}

/** Ngày này có đang dừng không. until = ngày cuối của đợt dừng, null = chưa hẹn ngày mở lại. */
export function pausedOn(list: Range[], date: ISODate): { until: ISODate | null } | null {
  const r = mergeRanges(list).find((x) => x.from <= date && date <= x.to);
  return r ? { until: r.to === FOREVER ? null : r.to } : null;
}

/** Số ngày dừng nằm trong (after, upTo] */
export function pausedDaysBetween(list: Range[], after: ISODate, upTo: ISODate): number {
  let n = 0;
  for (const r of mergeRanges(list)) {
    const a = r.from > after ? r.from : addDays(after, 1);
    const b = r.to < upTo ? r.to : upTo;
    if (a <= b) n += daysBetween(a, b) + 1;
  }
  return n;
}

/** Mốc theo góc nhìn của một học sinh sau khi áp các khoảng dừng. Gọi SAU withExtension. */
export function withPauses<T extends { date: ISODate; opens_at: ISODateTime; deadline_at: ISODateTime; is_off: boolean }>(
  m: T, list: Range[], now: ISODateTime,
): T {
  if (!list.length || m.is_off) return m;
  const shift = pausedDaysBetween(list, vnDate(m.deadline_at), vnDate(now));
  const opens = pausedOn(list, vnDate(m.opens_at));
  const out = { ...m };
  if (pausedOn(list, m.date)) out.is_off = true;
  else if (opens?.until && opens.until < m.date) out.opens_at = vnStartOfDay(addDays(opens.until, 1));
  if (shift) out.deadline_at = new Date(Date.parse(m.deadline_at) + shift * 86_400_000).toISOString();
  return out;
}
