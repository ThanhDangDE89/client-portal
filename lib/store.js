// Đọc/ghi Postgres cho webapp và trang quản trị. Dữ liệu Base do pipeline nạp (pipeline/sync.js).
// Trạng thái trả ra API là mã ổn định (overdue, done_late...), frontend dịch theo ngôn ngữ người dùng.
const crypto = require('crypto');
const cfg = require('./config');
const db = require('./db');
const { REQ_GROUP } = require('./base-api');
const insights = require('./insights');

const VN = (col) => `to_char(${col} AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD')`;
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const isDone = insights.isDone;

// Trạng thái hiển thị: overdue | in_progress | pending (yêu cầu chờ tiếp nhận) | not_started | done | done_late | failed | archived
function displayStatus(status, group, deadline, finished, today) {
  if (status === 10) return deadline && finished && finished > deadline ? 'done_late' : 'done';
  if (status === -1) return 'failed';
  if (status === -10) return 'archived';
  if (deadline && deadline < today) return 'overdue';
  if (status === 0) return group === REQ_GROUP ? 'pending' : 'not_started';
  return 'in_progress';
}
const BUCKET = { overdue: 0, in_progress: 1, pending: 1, not_started: 1, done_late: 2, done: 2 };

const getPortal = (slug) => db.one(`SELECT po.*, p.name AS project_name, p.is_closed, p.is_deleted, p.details_synced_at, p.status AS project_status
  FROM portals po JOIN projects p ON p.id = po.project_id WHERE po.slug=$1`, [slug]);

// ---------- Phiên đăng nhập (lưu DB, sống qua khởi động lại) ----------
async function createSession(slug, role) {
  const token = crypto.randomBytes(24).toString('hex');
  await db.q(`INSERT INTO sessions(token,slug,role,expires_at) VALUES ($1,$2,$3, now() + interval '12 hours')`, [token, slug, role]);
  db.q('DELETE FROM sessions WHERE expires_at < now()').catch(() => {});
  return token;
}
const getSession = (token) => (token ? db.one('SELECT slug, role FROM sessions WHERE token=$1 AND expires_at > now()', [token]) : null);
const deleteSession = (token) => db.q('DELETE FROM sessions WHERE token=$1', [token]);

async function login(slug, password) {
  const po = await getPortal(slug);
  if (!po || !password) return null;
  if (password === po.manager_key) return 'manager';
  if (password === po.password) return 'customer';
  return null;
}

// ---------- Task của 1 project ----------
async function loadTasks(projectId, today) {
  const rows = await db.many(`SELECT t.id, t.code, t.name, t.parent_id AS parent, t.kind, t.status, t.priority, t.assignee_id, t.content,
      extract(epoch from t.created_at_base)::bigint AS created, t.accepted_at, t.finished_at,
      ${VN('t.start_date')} AS start, ${VN('t.deadline')} AS deadline, ${VN('t.finished_at')} AS finished, coalesce(g.name, '') AS grp
    FROM tasks t LEFT JOIN project_groups g ON g.id = t.group_id AND NOT g.is_deleted
    WHERE t.project_id=$1 AND NOT t.is_deleted AND t.status <> -10`, [projectId]);
  return rows.map((r) => {
    const t = { id: r.id, code: r.code, name: r.name, parent: r.parent, kind: r.kind, start: r.start, deadline: r.deadline, finished: r.finished,
      assignee: Number(r.assignee_id) > 0 ? 'user #' + r.assignee_id : '', priority: r.priority, group: r.grp, createdAt: Number(r.created) || 0,
      status: displayStatus(r.status, r.grp, r.deadline, r.finished, today),
      requester: ((r.content || '').match(/Người yêu cầu:\s*([^<\n]+)/) || [])[1]?.trim() || null };
    // Trường nội bộ cho insight, không xuất ra API
    Object.defineProperty(t, 'raw', { value: r.status, enumerable: false });
    Object.defineProperty(t, 'finishedAt', { value: r.finished_at ? new Date(r.finished_at).toISOString() : null, enumerable: false });
    Object.defineProperty(t, 'acceptedAt', { value: r.accepted_at ? new Date(r.accepted_at).toISOString() : null, enumerable: false });
    return t;
  });
}

// ---------- Webapp của khách ----------
async function portalView(slug, role) {
  const po = await getPortal(slug);
  const today = todayVN();
  const all = await loadTasks(po.project_id, today);
  const tasks = all.filter((t) => t.kind === 'task');
  const groups = (await db.many(`SELECT name FROM project_groups WHERE project_id=$1 AND NOT is_deleted ORDER BY ord NULLS LAST, name`, [po.project_id])).map((g) => g.name);
  const pages = await db.many(`SELECT id, name, type, url, html FROM pages WHERE slug=$1 ORDER BY ord, created_at`, [slug]);
  // Lộ trình: chưa có API roadmap → mỗi nhóm task là 1 dòng ('' = chưa xếp nhóm); thời gian = min(start) .. max(deadline)
  const phases = [...groups, ''].map((name) => {
    const ts = tasks.filter((t) => t.group === name && !t.parent);
    const starts = ts.map((t) => t.start || t.deadline).filter(Boolean).sort();
    const ends = ts.map((t) => t.deadline || t.start).filter(Boolean).sort();
    const done = ts.filter((t) => isDone(t.status)).length;
    return { name, start: starts[0] || null, end: ends.pop() || null, pct: ts.length ? Math.round((done / ts.length) * 100) : 0,
      tasks: ts.map(({ code, name, start, deadline, status }) => ({ code, name, start, end: deadline, status })) };
  }).filter((p) => p.tasks.length);
  return {
    portal: { slug, name: po.display_name, color: po.color, logo: po.display_name[0]?.toUpperCase() || '?', pages },
    role,
    project: { name: po.project_name, hasRequestGroup: groups.some((g) => g.trim().toLowerCase() === REQ_GROUP.toLowerCase()), closed: po.is_closed },
    today,
    tasks: tasks.sort((a, b) => (BUCKET[a.status] ?? 3) - (BUCKET[b.status] ?? 3) || (a.deadline || '9999').localeCompare(b.deadline || '9999')),
    issues: all.filter((t) => t.kind === 'issue'),
    groups,
    phases,
    syncedAt: po.details_synced_at,
    // Cố ý không trả: chi phí, khoản thu, lãi lỗ, vai trò, mô tả nội bộ
  };
}

// Nút “Cập nhật”: chỉ gọi Base nếu đã quá thời gian chờ, tránh vượt hạn mức API
async function refreshPortal(slug) {
  const po = await getPortal(slug);
  const age = po.details_synced_at ? (Date.now() - new Date(po.details_synced_at)) / 1000 : Infinity;
  if (age < cfg.refreshCooldownSec) return { status: 'skipped', nextInSec: Math.ceil(cfg.refreshCooldownSec - age) };
  await require('../pipeline/sync').refreshProject(po.project_id);
  return { status: 'refreshed' };
}

// ---------- Trang tuỳ chỉnh ----------
async function addPage(slug, { name, type, url, html }) {
  if (!name || !name.trim()) return { errorKey: 'pageNameMissing' };
  if (type === 'embed') {
    let u; try { u = new URL(url); } catch { return { errorKey: 'badLink' }; }
    if (u.protocol !== 'https:') return { errorKey: 'httpsOnly' };
    if (!cfg.embedAllow.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) return { errorKey: 'domainNotAllowed', detail: u.hostname };
  } else if (type === 'html') {
    if (!html || !html.trim()) return { errorKey: 'htmlEmpty' };
    if (html.length > 2e6) return { errorKey: 'htmlTooLarge' };
  } else return { errorKey: 'badPageType' };
  const id = 'pg' + crypto.randomBytes(4).toString('hex');
  await db.q(`INSERT INTO pages(id,slug,name,type,url,html,ord) VALUES ($1,$2,$3,$4,$5,$6,(SELECT coalesce(max(ord),0)+1 FROM pages WHERE slug=$2))`,
    [id, slug, name.trim(), type, type === 'embed' ? url : null, type === 'html' ? html : null]);
  return { ok: true, id };
}
async function deletePage(slug, id) { return (await db.q('DELETE FROM pages WHERE slug=$1 AND id=$2', [slug, id])).rowCount > 0; }

// ---------- Quản trị: danh sách portal ----------
async function adminOverview() {
  const portals = await db.many(`SELECT po.slug, po.display_name, po.password, po.manager_key, p.id AS project_id, p.name AS project_name, p.url AS project_url,
      p.status, p.is_closed, p.is_deleted, p.closed_at, p.details_synced_at, s.name AS service_name,
      (SELECT count(*) FROM pages pg WHERE pg.slug=po.slug)::int AS pages,
      count(t.id) FILTER (WHERE t.kind='task')::int AS tasks,
      count(t.id) FILTER (WHERE t.kind='task' AND t.status=10)::int AS done,
      count(t.id) FILTER (WHERE t.kind='task' AND t.status NOT IN (10,-1) AND t.deadline < now())::int AS overdue,
      EXISTS (SELECT 1 FROM project_groups g WHERE g.project_id=p.id AND NOT g.is_deleted AND g.name=$1) AS has_request_group
    FROM portals po JOIN projects p ON p.id=po.project_id LEFT JOIN services s ON s.id=p.service_id
    LEFT JOIN tasks t ON t.project_id=p.id AND NOT t.is_deleted AND t.status <> -10
    GROUP BY po.slug, p.id, s.name ORDER BY p.is_closed, po.created_at DESC`, [REQ_GROUP]);
  const totals = await db.one(`SELECT
      count(*) FILTER (WHERE NOT is_closed)::int AS open_projects,
      count(*) FILTER (WHERE is_closed)::int AS closed_projects,
      (SELECT count(*) FROM tasks WHERE NOT is_deleted AND kind='task')::int AS tasks,
      (SELECT count(*) FROM tasks WHERE NOT is_deleted AND kind='issue')::int AS issues
    FROM projects WHERE NOT is_deleted`);
  const pl = await db.one(`SELECT value, updated_at FROM app_state WHERE key='pipeline'`);
  return {
    rootDomain: cfg.rootDomain,
    service: { group: cfg.serviceGroup, name: cfg.serviceName },
    totals: { openProjects: totals.open_projects, closedProjects: totals.closed_projects, tasks: totals.tasks, issues: totals.issues },
    portals: portals.map((p) => ({
      slug: p.slug, displayName: p.display_name, password: p.password, managerKey: p.manager_key,
      projectId: p.project_id, projectName: p.project_name, projectUrl: p.project_url, serviceName: p.service_name,
      status: p.status, isClosed: p.is_closed, isDeleted: p.is_deleted, closedAt: p.closed_at, detailsSyncedAt: p.details_synced_at,
      pages: p.pages, tasks: p.tasks, done: p.done, overdue: p.overdue, hasRequestGroup: p.has_request_group,
    })),
    pipeline: pl ? {
      heartbeatAt: pl.updated_at, running: pl.value.running || null, queued: pl.value.queued || 0,
      apiPerMinute: pl.value.apiPerMinute,
    } : null,
  };
}

// ---------- Quản trị: dashboard ----------
async function projectInsights(projectId) {
  const today = todayVN();
  const tasks = (await loadTasks(projectId, today)).filter((t) => t.kind === 'task' && !t.parent);
  const snapshots = await db.many(`SELECT to_char(snap_date,'YYYY-MM-DD') AS date, pct, overdue, done, total FROM project_snapshots WHERE project_id=$1 ORDER BY snap_date`, [projectId]);
  return insights.compute({ tasks, snapshots, today, requestGroup: REQ_GROUP });
}

// Tổng hợp mọi dự án đang mở (có portal) + chỉ số tóm tắt của từng dự án
async function adminDashboard() {
  const list = await db.many(`SELECT po.slug, p.id, p.name FROM portals po JOIN projects p ON p.id=po.project_id
    WHERE NOT p.is_closed AND NOT p.is_deleted ORDER BY p.name`);
  const projects = [];
  for (const p of list) {
    const i = await projectInsights(p.id);
    projects.push({ slug: p.slug, projectId: p.id, name: p.name, insights: i });
  }
  const today = todayVN();
  const sum = (f) => projects.reduce((a, p) => a + f(p.insights), 0);
  const measured = sum((i) => i.onTime.measured), onTime = sum((i) => i.onTime.onTime);
  const total = sum((i) => i.planning.total), unplanned = sum((i) => i.planning.unplanned);
  // Xu hướng toàn bộ: % hoàn thành gộp theo ngày (tổng xong / tổng task) từ snapshot
  const series = (await db.many(`SELECT to_char(s.snap_date,'YYYY-MM-DD') AS date, sum(s.done)::int AS done, sum(s.total)::int AS total, sum(s.overdue)::int AS overdue
      FROM project_snapshots s JOIN projects p ON p.id=s.project_id
      WHERE NOT p.is_closed AND NOT p.is_deleted AND s.snap_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 56
      GROUP BY s.snap_date ORDER BY s.snap_date`)).map((r) => ({ ...r, pct: r.total ? Math.round((r.done / r.total) * 100) : 0 }));
  const done = sum((i) => i.onTime.done), overdueNow = sum((i) => i.overdue.count);
  const base = [...series].reverse().find((s) => s.date <= insights.addDays(today, -7));
  return {
    today,
    totals: {
      projects: projects.length,
      tasks: total,
      pct: total ? Math.round((done / total) * 100) : 0,
      behind: projects.filter((p) => p.insights.schedule.label === 'behind').length,
      atRisk: projects.filter((p) => p.insights.forecast.willMeet === false).length,
      overdue: overdueNow,
      dueSoon: sum((i) => i.risk7.due),
      onTimeRate: measured ? Math.round((onTime / measured) * 100) : null,
      requestsPending: sum((i) => i.requests.pending),
      unplannedPct: total ? Math.round((unplanned / total) * 100) : 0,
    },
    trend: { series, weekCompare: base ? { from: base.date, pctDelta: (total ? Math.round((done / total) * 100) : 0) - base.pct, overdueDelta: overdueNow - base.overdue, doneDelta: done - base.done } : null },
    projects: projects.map((p) => ({
      slug: p.slug, projectId: p.projectId, name: p.name,
      pct: p.insights.schedule.pct, expectedPct: p.insights.schedule.expectedPct, schedule: p.insights.schedule.label,
      overdue: p.insights.overdue.count, dueSoon: p.insights.risk7.due, onTimeRate: p.insights.onTime.rate,
      forecastDate: p.insights.forecast.date, target: p.insights.forecast.target, willMeet: p.insights.forecast.willMeet,
      requestsPending: p.insights.requests.pending, unplannedPct: p.insights.planning.unplannedPct,
    })),
  };
}

// ---------- Quản trị: lịch sử pipeline (phân trang) ----------
async function pipelineRuns(page, pageSize = 10) {
  const total = (await db.one('SELECT count(*)::int AS n FROM sync_runs')).n;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const p = Math.min(Math.max(1, page || 1), pages);
  const rows = await db.many(`SELECT id, job, trigger, status, started_at, finished_at, stats, error FROM sync_runs ORDER BY id DESC LIMIT $1 OFFSET $2`, [pageSize, (p - 1) * pageSize]);
  return { page: p, pageSize, total, pages,
    items: rows.map((r) => ({ id: Number(r.id), job: r.job, trigger: r.trigger, status: r.status, startedAt: r.started_at, finishedAt: r.finished_at, stats: r.stats, error: r.error })) };
}
const requestSync = (job) => db.q('INSERT INTO sync_requests(job) VALUES ($1)', [job]);
const projectExists = async (id) => !!(await db.one('SELECT 1 FROM portals WHERE project_id=$1', [id]));

module.exports = { getPortal, login, createSession, getSession, deleteSession, portalView, refreshPortal, addPage, deletePage,
  adminOverview, adminDashboard, projectInsights, projectExists, pipelineRuns, requestSync };
