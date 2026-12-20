/**
 * Đọc bảng pauses (migration 007). Chủ sở hữu: Sếp.
 * Chưa chạy migration 007 thì coi như không có đợt dừng nào (web vẫn chạy bình thường).
 */
import type { Pause } from '../../shared/types';
import { db } from './supabase';

export const PAUSE_COLS = 'id,class_id,student_id,from_date,to_date,note,created_at';

export function pausesMissing(err: { code?: string; message?: string } | null): boolean {
  return !!err && (err.code === '42P01' || err.code === 'PGRST205');
}

export async function loadPauses(): Promise<Pause[]> {
  const out: Pause[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await db().from('pauses').select(PAUSE_COLS).order('from_date').order('id').range(from, from + 999);
    if (r.error) {
      if (pausesMissing(r.error)) return [];
      throw new Error(r.error.message);
    }
    const rows = (r.data ?? []) as Pause[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
