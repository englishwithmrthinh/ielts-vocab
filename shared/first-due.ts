/**
 * "Chưa có từ thì chưa có bài": mốc đến TRƯỚC mốc đầu tiên của học sinh thì không tính (như chưa vào lớp).
 * Mốc đầu tiên = idx nhỏ nhất trong: các mốc em đã có bài (assignments; bỏ bài rỗng 0 câu chưa nộp), và hạn của các từ em CHƯA làm lần nào
 * (student_words.last_answered_at null → due_idx là mốc làm lần đầu, kể cả sau khi thầy "Sửa" dời mốc).
 * Hàm thuần — không đụng database. Chủ sở hữu: Sếp.
 */
export type FirstIdxMap = Map<string, number>; // student_id → idx mốc đầu tiên; không có = chưa có bài nào

export function firstIdxOf(assignmentIdxs: (number | null | undefined)[], unansweredDueIdxs: number[]): number | null {
  let min: number | null = null;
  for (const i of [...assignmentIdxs, ...unansweredDueIdxs]) if (typeof i === 'number' && (min === null || i < min)) min = i;
  return min;
}

/** Bài này có tính là "đã có bài" không: bài rỗng (0 câu bắt buộc) không, DÙ đã nộp hay chưa.
 *  Lý do: trước đây có lỗi — học sinh chưa có từ bấm "Bắt đầu" tạo bài 0 câu rồi nộp bài rỗng,
 *  rồi các mốc sau bị tính là bài thật và trừ trễ (xem mục 9 của tài liệu bàn giao). */
export function countsAsStarted(a: { required_count: number | null }): boolean {
  return (a.required_count ?? 0) > 0;
}

export function beforeFirst(m: { idx: number | null }, firstIdx: number | null | undefined): boolean {
  if (m.idx === null) return false;
  return firstIdx === null || firstIdx === undefined || m.idx < firstIdx;
}
