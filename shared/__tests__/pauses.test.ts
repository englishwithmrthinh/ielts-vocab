import { describe, expect, it } from 'vitest';
import type { Assignment, Milestone, Pause } from '../types';
import { assignIdx, milestonesOfMonth } from '../milestones';
import { pausedDaysBetween, pausedOn, pausesFor, withPauses } from '../pauses';
import { daysLate, unsubmittedStatus } from '../lateness';
import { vnDate } from '../time';
import { statesOf } from '../../netlify/lib/student-status';
import { buildOverview } from '../../src/admin/lib/overview';

const p = (o: Partial<Pause>): Pause => ({ id: 'p', class_id: null, student_id: null, from_date: '2027-02-03', to_date: '2027-02-14', note: null, created_at: '', ...o });
const M = assignIdx([...milestonesOfMonth('2027-01'), ...milestonesOfMonth('2027-02')]).map((m) => ({ ...m, id: m.date })) as unknown as Milestone[];
const at = (d: string) => `${d}T10:00:00+07:00`;
const get = (d: string) => M.find((m) => m.date === d)!;
const st = { id: 's', class_id: 'c', created_at: '2026-10-01T00:00:00Z' };
const tet = [p({})]; // Thứ 4 03/02 → hết CN 14/02
const states = (now: string, asg: Map<string, Assignment> = new Map()) =>
  Object.fromEntries(statesOf(st, M, asg, new Map(), get('2027-01-31').idx!, at(now), tet).map((x) => [x.m.date, x.status]));

describe('tạm dừng', () => {
  it('chọn đúng đợt: cả trung tâm, đúng lớp, đúng em', () => {
    const all = [p({ id: 'a' }), p({ id: 'b', class_id: 'c' }), p({ id: 'c', class_id: 'x' }), p({ id: 'd', student_id: 's' }), p({ id: 'e', student_id: 'y' })];
    expect(pausesFor(st, all).map((x) => x.id)).toEqual(['a', 'b', 'd']);
  });
  it('gộp đợt chồng nhau, không đếm ngày hai lần', () => {
    const l = [p({}), p({ from_date: '2027-02-10', to_date: '2027-02-16' })];
    expect(pausedDaysBetween(l, '2027-02-02', '2027-02-28')).toBe(14);
    expect(pausedOn(l, '2027-02-12')).toEqual({ until: '2027-02-16' });
  });
  it('mốc trong Tết biến mất, trong lúc nghỉ và cả sau khi mở lại', () => {
    for (const d of ['2027-02-06', '2027-02-20']) {
      const s = states(d);
      for (const x of ['2027-02-05', '2027-02-07', '2027-02-09', '2027-02-12', '2027-02-14']) expect(s[x]).toBeUndefined();
    }
  });
  it('nợ trước Tết: vẫn nợ, số ngày trễ đứng yên lúc nghỉ, đếm tiếp sau nghỉ', () => {
    const late = (d: string) => { const m = withPauses(get('2027-01-31'), tet, at(d)); return [unsubmittedStatus(m, at(d)), daysLate(vnDate(m.deadline_at), at(d))]; };
    expect(late('2027-02-02')).toEqual(['owing', 2]);
    expect(late('2027-02-03')).toEqual(['owing', 2]);
    expect(late('2027-02-14')).toEqual(['owing', 2]);
    expect(late('2027-02-15')).toEqual(['owing', 3]);
  });
  it('mốc Thứ 3 sau Tết mở vào ngày đầu hết nghỉ, hạn giữ nguyên', () => {
    const m = withPauses(get('2027-02-16'), tet, at('2027-02-15'));
    expect(vnDate(m.opens_at)).toBe('2027-02-15');
    expect(m.deadline_at).toBe(get('2027-02-16').deadline_at);
    expect(states('2027-02-15')['2027-02-16']).toBe('open');
  });
  it('mốc mở giữa đợt dừng thì chờ hết dừng mới mở', () => {
    const mid = [p({ from_date: '2027-02-03', to_date: '2027-02-04' })];
    const m = withPauses(get('2027-02-05'), mid, at('2027-02-03'));
    expect(unsubmittedStatus(m, at('2027-02-03'))).toBe('locked');
    expect(unsubmittedStatus(m, at('2027-02-05'))).toBe('open');
  });
  it('dừng không hẹn ngày: mọi mốc sau đó nghỉ', () => {
    const l = [p({ to_date: null })];
    expect(withPauses(get('2027-02-28'), l, at('2027-02-10')).is_off).toBe(true);
    expect(pausedOn(l, '2027-05-01')).toEqual({ until: null });
    expect(withPauses(get('2027-02-02'), l, at('2027-02-10')).is_off).toBe(false);
  });
  it('bài đã nộp trong mốc tạm dừng giữ nguyên', () => {
    const a = { id: 'a', student_id: 's', milestone_id: '2027-02-05', status: 'submitted' } as Assignment;
    expect(states('2027-02-20', new Map([['s|2027-02-05', a]]))['2027-02-05']).toBe('submitted');
  });
  it('Tổng quan: em đang dừng không bị nhắc nợ; em lớp khác vẫn như cũ', () => {
    const two = [{ ...st, code: 'A', name: 'A' }, { ...st, id: 't', class_id: 'x', code: 'B', name: 'B' }];
    const o = buildOverview(at('2027-02-06'), two, M, [], new Map(), undefined, [p({ class_id: 'c' })]);
    expect(o.owing.map((x) => x.studentId)).toEqual(['t']);
    expect(o.pausedCount).toBe(1);
    expect(o.today.total).toBe(1);
  });
});
