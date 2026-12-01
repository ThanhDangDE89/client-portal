-- Dữ liệu Base Project kéo về (ELT): service → project → nhóm/board → task/issue.
-- Cột raw giữ nguyên bản ghi API để sau này dựng thêm báo cáo không phải kéo lại.

CREATE TABLE services (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  code            text,
  group_id        text,
  group_name      text,
  model           text,
  status          int,
  is_deleted      boolean NOT NULL DEFAULT false,      -- không còn trả về từ API
  created_at_base timestamptz,
  updated_at_base timestamptz,
  raw             jsonb,
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  synced_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id                 text PRIMARY KEY,
  service_id         text REFERENCES services(id),
  name               text NOT NULL,
  prefix             text,
  status             int,                              -- 0 open · 1 in progress · 5 on hold · 10 completed · -1 archived
  is_closed          boolean NOT NULL DEFAULT false,   -- status 10 hoặc -1
  closed_at          timestamptz,                      -- lúc pipeline phát hiện đóng
  is_deleted         boolean NOT NULL DEFAULT false,   -- không còn thấy trên Base
  creator_id         bigint,
  owners             jsonb,
  followers          jsonb,
  start_date         timestamptz,
  deadline           timestamptz,
  url                text,
  created_at_base    timestamptz,
  updated_at_base    timestamptz,
  raw                jsonb,
  first_seen_at      timestamptz NOT NULL DEFAULT now(),
  synced_at          timestamptz NOT NULL DEFAULT now(),  -- lần cập nhật thông tin project
  details_synced_at  timestamptz                          -- lần kéo nhóm/board/task gần nhất
);
CREATE INDEX projects_service_idx ON projects(service_id);
CREATE INDEX projects_open_idx ON projects(is_closed, is_deleted);

CREATE TABLE project_groups (
  id          text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        text NOT NULL,
  color       text,
  ord         int,
  status      int,
  is_deleted  boolean NOT NULL DEFAULT false,
  synced_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_groups_project_idx ON project_groups(project_id);

CREATE TABLE boards (
  id          text PRIMARY KEY,
  project_id  text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name        text,
  prefix      text,
  metatype    text,                                    -- tasks | issue
  status      int,
  is_deleted  boolean NOT NULL DEFAULT false,
  synced_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX boards_project_idx ON boards(project_id);

-- Task và issue chung một bảng, phân biệt bằng kind (theo metatype của board)
CREATE TABLE tasks (
  id              text PRIMARY KEY,
  project_id      text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  board_id        text,
  kind            text NOT NULL DEFAULT 'task',        -- task | issue
  group_id        text,
  parent_id       text,
  counter         int,
  code            text,
  name            text NOT NULL,
  content         text,
  status          int,                                 -- 0 draft · 1 active · 10 done · -1 failed · -10 archived
  priority        int,
  assignee_id     bigint,
  owner_id        bigint,
  creator_id      bigint,
  stage_id        text,
  start_date      timestamptz,
  deadline        timestamptz,
  finished_at     timestamptz,
  url             text,
  is_deleted      boolean NOT NULL DEFAULT false,
  created_at_base timestamptz,
  updated_at_base timestamptz,
  raw             jsonb,
  synced_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tasks_project_idx ON tasks(project_id) WHERE NOT is_deleted;
CREATE INDEX tasks_group_idx ON tasks(group_id);

-- Webapp theo subdomain: chỉ tạo tự động cho project của service đích
CREATE TABLE portals (
  slug          text PRIMARY KEY,
  project_id    text NOT NULL UNIQUE REFERENCES projects(id),
  display_name  text NOT NULL,
  color         text NOT NULL DEFAULT '#1e6fd9',
  password      text NOT NULL,
  manager_key   text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE pages (
  id          text PRIMARY KEY,
  slug        text NOT NULL REFERENCES portals(slug) ON DELETE CASCADE,
  name        text NOT NULL,
  type        text NOT NULL CHECK (type IN ('embed','html')),
  url         text,
  html        text,
  ord         int NOT NULL DEFAULT 1,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pages_slug_idx ON pages(slug);

CREATE TABLE sessions (
  token       text PRIMARY KEY,
  slug        text NOT NULL,
  role        text NOT NULL,
  expires_at  timestamptz NOT NULL
);

-- Nhật ký pipeline
CREATE TABLE sync_runs (
  id           bigserial PRIMARY KEY,
  job          text NOT NULL,                          -- catalog | details | project
  trigger      text NOT NULL,                          -- schedule | manual | refresh
  status       text NOT NULL DEFAULT 'running',        -- running | succeeded | failed
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  stats        jsonb,
  error        text
);
CREATE INDEX sync_runs_job_idx ON sync_runs(job, started_at DESC);

-- Yêu cầu chạy pipeline từ trang quản trị (worker đọc định kỳ)
CREATE TABLE sync_requests (
  id           bigserial PRIMARY KEY,
  job          text NOT NULL,
  project_id   text,
  requested_at timestamptz NOT NULL DEFAULT now(),
  picked_at    timestamptz
);
