-- Ảnh chụp số liệu tiến độ mỗi ngày của từng project (để so sánh theo tuần, vẽ xu hướng).
-- Pipeline ghi/ghi đè bản của ngày hôm nay mỗi lần kéo chi tiết project. Chỉ tính task cấp cao nhất (không tính task con).
CREATE TABLE project_snapshots (
  project_id     text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  snap_date      date NOT NULL,                    -- ngày theo giờ Việt Nam
  total          int NOT NULL,                     -- task (không tính lưu trữ)
  done           int NOT NULL,
  done_late      int NOT NULL,                     -- xong sau deadline
  overdue        int NOT NULL,                     -- chưa xong, đã qua deadline
  in_progress    int NOT NULL,
  not_started    int NOT NULL,
  unplanned      int NOT NULL,                     -- thiếu deadline hoặc chưa xếp nhóm
  requests       int NOT NULL,                     -- yêu cầu từ khách
  requests_pending int NOT NULL,                   -- yêu cầu chờ tiếp nhận
  pct            int NOT NULL,                     -- % hoàn thành
  taken_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, snap_date)
);

-- Thời điểm yêu cầu của khách được tiếp nhận (lần đầu chuyển khỏi trạng thái nháp), lấy từ task/get.activity
ALTER TABLE tasks ADD COLUMN accepted_at timestamptz;
ALTER TABLE tasks ADD COLUMN activity_checked_at timestamptz;
