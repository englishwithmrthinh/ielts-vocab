/**
 * Nộp muộn: đúng hạn 100%, mỗi ngày lịch trễ trừ 10%, sàn ở 0%.
 * KHÔNG CÓ "BỎ BÀI": trễ bao lâu cũng vẫn còn nợ, phải làm bù đến khi đủ.
 * (Luật cũ "trễ > 7 ngày = abandoned = 0" đã bỏ theo quyết định của giáo viên 07/12/2026.)
 * Hàm thuần — không đụng database.
 */
import type { AssignmentStatus, ISODate, ISODateTime } from './types';
import { LATENESS } from './question-config';
import { daysBetween, vnDate } from './time';

/** Số ngày trễ khi nộp vào `at`. Truyền NGÀY HẠN (vnDate(m.deadline_at)) để hạn đã gia hạn được tính đúng. */
export function daysLate(milestoneDate: ISODate, at: ISODateTime): number {
  return Math.max(0, daysBetween(milestoneDate, vnDate(at)));
}

/** Điểm % theo số ngày trễ, sàn 0. Không còn trường hợp "quá hạn bù" — bài trễ bao lâu cũng nộp được. */
export function scoreForDaysLate(days: number): number {
  return Math.max(0, 100 - LATENESS.penaltyPerDay * days);
}

/** Điểm nếu nộp ngay lúc `at` (0 nếu đã trễ nhiều ngày) */
export function scoreIfSubmittedAt(milestoneDate: ISODate, at: ISODateTime): number {
  return scoreForDaysLate(daysLate(milestoneDate, at));
}

/**
 * Trạng thái của một bài CHƯA nộp tại thời điểm `now`.
 * (Bài đã nộp luôn là 'submitted'; bài của mốc Nghỉ là 'off'.)
 * Sau hạn: luôn 'owing' — không còn 'abandoned'.
 */
export function unsubmittedStatus(
  m: { date: ISODate; opens_at: ISODateTime; deadline_at: ISODateTime; is_off: boolean },
  now: ISODateTime,
): AssignmentStatus {
  if (m.is_off) return 'off';
  const t = Date.parse(now);
  if (t < Date.parse(m.opens_at)) return 'locked';
  if (t <= Date.parse(m.deadline_at)) return 'open';
  return 'owing';
}
