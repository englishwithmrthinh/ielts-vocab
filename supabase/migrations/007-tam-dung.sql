-- 007 · Tạm dừng lớp / học sinh (20/12/2026). Chạy MỘT lần trong Supabase → SQL Editor. Chạy lại cũng không lỗi.
-- Mỗi dòng là một đợt dừng. class_id và student_id cùng trống = cả trung tâm. to_date trống = đến khi thầy mở lại.
create table if not exists pauses (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid references classes(id) on delete cascade,
  student_id uuid references students(id) on delete cascade,
  from_date  date not null,
  to_date    date,
  note       text,
  created_at timestamptz not null default now(),
  check (class_id is null or student_id is null),
  check (to_date is null or to_date >= from_date)
);
alter table pauses enable row level security; -- chỉ server (service key) đọc/ghi
notify pgrst, 'reload schema';
