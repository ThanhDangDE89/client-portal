-- Trạng thái chung (heartbeat của pipeline, lịch chạy kế tiếp...)
CREATE TABLE app_state (
  key         text PRIMARY KEY,
  value       jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
