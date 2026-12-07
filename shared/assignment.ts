/**
 * Chọn từ cho một bài. Hàm thuần — không đụng database.
 *
 * - graded: từ đến hạn (due_idx <= idx của bài), quá hạn lâu nhất trước, rồi hộp thấp trước.
 *   Tối đa ASSIGNMENT_LIMITS.maxRequired. Phần dư = "Làm tiếp" (extra).
 * - Bài có ít hơn minRequired từ đến hạn: bù bằng câu ôn (filler) các từ ĐÃ HỌC
 *   (introduced = true), ưu tiên LÂU CHƯA ÔN nhất, rồi hộp thấp.
 *   KHÔNG đổi hộp. Không đụng từ chưa học (introduced = false) để tránh lặp 15 từ
 *   mới ở nhiều bài liên tiếp (lỗi phát hiện 18/11, xem mục 9 tài liệu bàn giao).
 */
import type { Box, ISODateTime, UUID } from './types';
import { ASSIGNMENT_LIMITS } from './question-config';

export interface StudentWordLite {
  word_id: UUID;
  box: Box;
  due_idx: number;
  introduced: boolean;
  typed_ok: boolean;
  /** Lần cuối trả lời (bất kỳ mode) — dùng để xoay vòng câu bù. null = chưa trả lời. */
  last_answered_at?: ISODateTime | null;
}

export interface WordSelection {
  graded: UUID[];
  extra: UUID[];
  filler: UUID[];
}

const byPriority = (a: StudentWordLite, b: StudentWordLite) =>
  a.due_idx - b.due_idx || a.box - b.box || (a.word_id < b.word_id ? -1 : 1);

export function dueWords<T extends StudentWordLite>(words: T[], idx: number): T[] {
  return words.filter((w) => w.due_idx <= idx).sort(byPriority);
}

export function selectWords(words: StudentWordLite[], idx: number): WordSelection {
  const due = dueWords(words, idx);
  const graded = due.slice(0, ASSIGNMENT_LIMITS.maxRequired).map((w) => w.word_id);
  const extra = due.slice(ASSIGNMENT_LIMITS.maxRequired).map((w) => w.word_id);
  return { graded, extra, filler: fillerWords(words, graded, idx) };
}

/** Câu ôn bù cho đủ minRequired. Chỉ lấy từ ĐÃ HỌC, lâu chưa ôn nhất trước. */
export function fillerWords(words: StudentWordLite[], exclude: UUID[], _idx: number): UUID[] {
  const need = ASSIGNMENT_LIMITS.minRequired - exclude.length;
  if (need <= 0) return [];
  const skip = new Set(exclude);
  const pool = words.filter((w) => !skip.has(w.word_id) && w.introduced);
  pool.sort((a, b) => {
    // null last_answered_at (không nên xảy ra khi introduced=true) đẩy lên đầu
    const at = a.last_answered_at ?? '';
    const bt = b.last_answered_at ?? '';
    return at.localeCompare(bt)
      || a.box - b.box
      || a.due_idx - b.due_idx
      || (a.word_id < b.word_id ? -1 : 1);
  });
  return pool.slice(0, need).map((w) => w.word_id);
}
