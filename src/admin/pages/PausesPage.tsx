/** Tạm dừng: đóng băng cả trung tâm, vài lớp, hoặc vài học sinh trong một khoảng ngày (nghỉ Tết, ốm, đi xa). */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ClassesResponse, Pause, Student } from '@shared/types';
import { addDays, vnDate } from '@shared/time';
import { adminApi } from '../lib/adminApi';
import { Badge, Button, Card, ErrorBox, PageHeader, inputCls } from '../ui';

type Scope = 'all' | 'classes' | 'students';
const SCOPES: { key: Scope; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'classes', label: 'Theo lớp' },
  { key: 'students', label: 'Từng học sinh' },
];
const dmy = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default function PausesPage() {
  const [params] = useSearchParams();
  const today = vnDate(new Date());
  const presetClass = params.get('lop');
  const [pauses, setPauses] = useState<Pause[] | null>(null);
  const [ready, setReady] = useState(true);
  const [classes, setClasses] = useState<ClassesResponse['classes']>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const [scope, setScope] = useState<Scope>('classes');
  const [classIds, setClassIds] = useState<string[]>(presetClass ? [presetClass] : []);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [from, setFrom] = useState(today);
  const [openEnded, setOpenEnded] = useState(false);
  const [to, setTo] = useState(addDays(today, 7));
  const [note, setNote] = useState('');

  const load = async () => {
    const r = await adminApi.pauses();
    setPauses(r.pauses);
    setReady(r.ready);
  };
  useEffect(() => {
    Promise.all([load(), adminApi.classes().then((r) => setClasses(r.classes)), adminApi.students().then((r) => setStudents(r.students))]).catch(setError);
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await fn(); await load(); return true; } catch (e) { setError(e); return false; } finally { setBusy(false); }
  };

  const ids = scope === 'classes' ? classIds : studentIds;
  const badRange = !from || (!openEnded && (!to || to < from));
  const submit = async () => {
    const who = scope === 'all' ? 'TẤT CẢ học sinh' : `${ids.length} ${scope === 'classes' ? 'lớp' : 'học sinh'}`;
    if (!confirm(`Tạm dừng ${who} từ ${dmy(from)} ${openEnded ? 'đến khi thầy mở lại' : `đến hết ${dmy(to)}`}?`)) return;
    if (await run(() => adminApi.addPause({ scope, ids: scope === 'all' ? undefined : ids, from, to: openEnded ? null : to, note }))) {
      setClassIds([]); setStudentIds([]); setNote('');
    }
  };

  const className = new Map(classes.map((c) => [c.id, c.name]));
  const studentById = new Map(students.map((s) => [s.id, s]));
  const nameOf = (p: Pause) => {
    if (p.student_id) { const s = studentById.get(p.student_id); return s ? `${s.name} (${s.code})` : 'Học sinh'; }
    if (p.class_id) return `Lớp ${className.get(p.class_id) ?? ''}`;
    return 'Tất cả học sinh';
  };
  const live = (pauses ?? []).filter((p) => !p.to_date || p.to_date >= today).sort((a, b) => a.from_date.localeCompare(b.from_date));
  const ended = (pauses ?? []).filter((p) => p.to_date && p.to_date < today).slice(0, 10);

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const chip = (on: boolean) => `rounded-lg px-3 py-2 text-left text-sm ring-1 transition ${on ? 'bg-teal-50 font-medium text-teal-900 ring-teal-400' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`;

  return (
    <>
      <PageHeader title="Tạm dừng" sub="Đóng băng lớp hoặc học sinh trong những ngày nghỉ. Hết ngày nghỉ thì tự mở lại." />
      <div className="space-y-4">
        <ErrorBox error={error} />
        {!ready && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">Cần chạy file SQL 007 trong Supabase trước khi dùng trang này.</p>}

        <Card>
          <h2 className="font-semibold text-slate-900">Tạo đợt dừng</h2>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Dừng cho ai">
            {SCOPES.map((s) => (
              <button key={s.key} type="button" aria-pressed={scope === s.key} onClick={() => setScope(s.key)} className={chip(scope === s.key)}>{s.label}</button>
            ))}
          </div>

          {scope === 'classes' && (
            <div className="mt-3 flex flex-wrap gap-2">
              {classes.filter((c) => c.active).map((c) => (
                <button key={c.id} type="button" aria-pressed={classIds.includes(c.id)} onClick={() => toggle(classIds, setClassIds, c.id)} className={chip(classIds.includes(c.id))}>
                  {c.name} <span className="text-slate-500">· {c.studentCount} em</span>
                </button>
              ))}
            </div>
          )}
          {scope === 'students' && (
            <div className="mt-3 grid max-h-72 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2 lg:grid-cols-3">
              {students.filter((s) => s.active).map((s) => (
                <button key={s.id} type="button" aria-pressed={studentIds.includes(s.id)} onClick={() => toggle(studentIds, setStudentIds, s.id)} className={chip(studentIds.includes(s.id))}>
                  {s.name} <span className="text-slate-500">· {(s.class_id && className.get(s.class_id)) || 'Chưa xếp lớp'}</span>
                </button>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="text-sm text-slate-700">Nghỉ từ ngày
              <input type="date" className={`${inputCls} mt-1`} value={from} min={addDays(today, -14)} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="text-sm text-slate-700">Đến hết ngày
              <input type="date" className={`${inputCls} mt-1 disabled:bg-slate-100`} value={openEnded ? '' : to} min={from} disabled={openEnded} onChange={(e) => setTo(e.target.value)} />
            </label>
            <label className="flex items-center gap-2 py-2 text-sm text-slate-700">
              <input type="checkbox" checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} /> Đến khi tôi mở lại
            </label>
            <label className="min-w-40 flex-1 text-sm text-slate-700">Ghi chú (không bắt buộc)
              <input className={`${inputCls} mt-1`} maxLength={100} placeholder="Nghỉ Tết" value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
          </div>
          <div className="mt-4">
            <Button disabled={busy || !ready || badRange || (scope !== 'all' && !ids.length)} onClick={submit}>Tạm dừng</Button>
          </div>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Mốc rơi vào ngày nghỉ: không có bài, không nợ, không tính chuyên cần.</li>
            <li>Bài nợ từ trước vẫn còn, nhưng ngày nghỉ không bị trừ điểm trễ.</li>
            <li>Từ đến hạn ôn dồn lại, sau nghỉ chia vào các bài, mỗi bài tối đa 40 câu.</li>
          </ul>
        </Card>

        <Card>
          <h2 className="font-semibold text-slate-900">Đang dừng và sắp dừng</h2>
          {!pauses ? <p className="py-4 text-sm text-slate-500">Đang tải…</p> : !live.length ? <p className="py-4 text-sm text-slate-500">Không có đợt dừng nào.</p> : (
            <ul className="mt-2 divide-y divide-slate-100">
              {live.map((p) => {
                const started = p.from_date <= today;
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-48 flex-1">
                      <p className="font-medium text-slate-900">{nameOf(p)} <Badge tone={started ? 'amber' : 'blue'}>{started ? 'Đang dừng' : 'Sắp dừng'}</Badge></p>
                      <p className="text-sm text-slate-500">{dmy(p.from_date)} → {p.to_date ? dmy(p.to_date) : 'đến khi mở lại'}{p.note ? ` · ${p.note}` : ''}</p>
                    </div>
                    <label className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-600">Đến hết
                      <input type="date" className={`${inputCls} w-auto`} disabled={busy} value={p.to_date ?? ''} min={p.from_date > today ? p.from_date : today}
                        onChange={(e) => { const v = e.target.value; if (v && v >= today && v >= p.from_date) run(() => adminApi.updatePause(p.id, v)); }} />
                    </label>
                    <Button variant="secondary" disabled={busy} onClick={() => {
                      if (confirm(started ? `Mở lại ${nameOf(p)} từ hôm nay?` : `Huỷ đợt dừng của ${nameOf(p)}?`)) run(() => adminApi.endPause(p.id));
                    }}>{started ? 'Mở lại ngay' : 'Huỷ'}</Button>
                  </li>
                );
              })}
            </ul>
          )}
          {ended.length > 0 && (
            <details className="mt-3 text-sm text-slate-600">
              <summary className="cursor-pointer">Đã kết thúc ({ended.length})</summary>
              <ul className="mt-2 space-y-1">{ended.map((p) => <li key={p.id}>{nameOf(p)}: {dmy(p.from_date)} → {dmy(p.to_date!)}{p.note ? ` · ${p.note}` : ''}</li>)}</ul>
            </details>
          )}
        </Card>
      </div>
    </>
  );
}
