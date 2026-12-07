-- 006-bo-bo-bai.sql — Bỏ luật "trễ 7 ngày = Bỏ bài (0 điểm)".
-- Quyết định 07/12/2026 của giáo viên: trễ bao lâu cũng vẫn là "Nợ", làm bù đến khi đủ.
-- Chuyển mọi bài đang ở trạng thái 'abandoned' về 'owing' rồi gỡ 'abandoned' khỏi check constraint.
-- Chạy TRƯỚC khi deploy code mới (code mới không còn hiểu 'abandoned').
-- An toàn chạy lại nhiều lần (idempotent).

-- 1) Chuyển dữ liệu
update assignments set status = 'owing' where status = 'abandoned';

-- 2) Thay check constraint (chỉ còn locked/open/submitted/owing/off)
alter table assignments drop constraint if exists assignments_status_check;
alter table assignments add constraint assignments_status_check
  check (status in ('locked','open','submitted','owing','off'));
