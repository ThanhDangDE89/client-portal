// ELT: Base Project API → Postgres.
//   catalog : project/list của service đích (rẻ, vài lần gọi) → phát hiện project mới/đóng, tạo portal
//   details : nhóm, board, task/issue của từng project đang mở (đắt, chạy hằng ngày hoặc theo yêu cầu)
const crypto = require('crypto');
const cfg = require('../lib/config');
const db = require('../lib/db');
const base = require('../lib/base-api');

const ts = (unix) => (unix ? new Date(unix * 1000) : null);
const isClosedStatus = (s) => s === 10 || s === -1;
const secret = () => crypto.randomBytes(4).toString('hex');

function normalize(name) {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/^(cong ty|cty)\s+/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
const customerName = (projectName) => projectName.split(/\s+[-–]\s+Triển khai/i)[0].trim();

async function run(job, trigger, fn) {
  const r = await db.one('INSERT INTO sync_runs(job, trigger) VALUES ($1,$2) RETURNING id', [job, trigger]);
  const calls0 = base.stats().calls;
  try {
    const stats = await fn();
    stats.apiCalls = base.stats().calls - calls0;
    await db.q(`UPDATE sync_runs SET status='succeeded', finished_at=now(), stats=$2 WHERE id=$1`, [r.id, stats]);
    return stats;
  } catch (e) {
    await db.q(`UPDATE sync_runs SET status='failed', finished_at=now(), error=$2, stats=$3 WHERE id=$1`, [r.id, e.message, { apiCalls: base.stats().calls - calls0 }]);
    throw e;
  }
}

// ---------- catalog ----------
async function createPortalIfMissing(c, p) {
  const has = await c.query('SELECT 1 FROM portals WHERE project_id=$1', [p.id]);
  if (has.rowCount) return null;
  const cust = customerName(p.name);
  const baseSlug = normalize(cust) || 'kh';
  for (let i = 0; ; i++) {
    const slug = i ? baseSlug + i : baseSlug;
    if (['admin', 'www', 'api'].includes(slug)) continue;
    const r = await c.query(`INSERT INTO portals(slug, project_id, display_name, password, manager_key) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (slug) DO NOTHING`,
      [slug, p.id, cust, secret(), secret()]);
    if (r.rowCount) return slug;
  }
}

// Chỉ lấy service đích (BASE_SERVICE_GROUP / BASE_SERVICE_NAME), mặc định nhóm Data / Triển khai KH
async function findTargetService() {
  const services = await base.all('service/all', 'services');
  const s = services.find((x) => x.name === cfg.serviceName && x.group_name === cfg.serviceGroup);
  if (!s) throw new Error(`Không tìm thấy service “${cfg.serviceName}” trong nhóm “${cfg.serviceGroup}”`);
  return s;
}

async function syncCatalog(trigger = 'schedule') {
  return run('catalog', trigger, async () => {
    const s = await findTargetService();
    const projects = await base.all('project/list', 'projects', { service_id: s.id });
    const st = { service: s.name, projects: projects.length, newProjects: 0, closed: [], reopened: [], newPortals: [] };

    await db.tx(async (c) => {
      await c.query(`INSERT INTO services(id,name,code,group_id,group_name,model,status,created_at_base,updated_at_base,raw,is_deleted,synced_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,now())
        ON CONFLICT (id) DO UPDATE SET name=$2,code=$3,group_id=$4,group_name=$5,model=$6,status=$7,created_at_base=$8,updated_at_base=$9,raw=$10,is_deleted=false,synced_at=now()`,
        [s.id, s.name, s.code, s.group_id || null, s.group_name || null, s.model, s.status, ts(s.created_at), ts(s.updated_at), s]);

      const before = new Map((await c.query('SELECT id, is_closed FROM projects WHERE service_id=$1', [s.id])).rows.map((r) => [r.id, r.is_closed]));
      for (const p of projects) {
        const closed = isClosedStatus(p.status);
        if (!before.has(p.id)) st.newProjects++;
        else if (closed && !before.get(p.id)) st.closed.push(p.name);
        else if (!closed && before.get(p.id)) st.reopened.push(p.name);
        await c.query(`INSERT INTO projects(id,service_id,name,prefix,status,is_closed,closed_at,creator_id,owners,followers,start_date,deadline,url,created_at_base,updated_at_base,raw,is_deleted,synced_at)
          VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $6 THEN now() END,$7,$8,$9,$10,$11,$12,$13,$14,$15,false,now())
          ON CONFLICT (id) DO UPDATE SET service_id=$2,name=$3,prefix=$4,status=$5,is_closed=$6,
            closed_at=CASE WHEN $6 AND NOT projects.is_closed THEN now() WHEN NOT $6 THEN NULL ELSE projects.closed_at END,
            creator_id=$7,owners=$8,followers=$9,start_date=$10,deadline=$11,url=$12,created_at_base=$13,updated_at_base=$14,raw=$15,is_deleted=false,synced_at=now()`,
          [p.id, p.service_id, p.name, p.prefix, p.status, closed, p.creator_id, JSON.stringify(p.owners || []), JSON.stringify(p.followers || []),
            ts(p.start_date), ts(p.deadline), p.url, ts(p.created_at), ts(p.updated_at), p]);
        if (!closed) { const slug = await createPortalIfMissing(c, p); if (slug) st.newPortals.push(slug); }
      }
      // Project đã có portal nhưng không còn trong service (bị xoá, chuyển service, mất quyền xem)
      const gone = await c.query(`UPDATE projects SET is_deleted=true WHERE NOT is_deleted AND id IN (SELECT project_id FROM portals) AND NOT (id = ANY($1)) RETURNING name`, [projects.map((p) => p.id)]);
      st.deleted = gone.rows.map((r) => r.name);
      // Dọn dữ liệu ngoài phạm vi (service khác) không gắn với portal nào
      const out = await c.query(`DELETE FROM projects WHERE NOT (id = ANY($1)) AND id NOT IN (SELECT project_id FROM portals)`, [projects.map((p) => p.id)]);
      await c.query(`DELETE FROM services WHERE id <> $1 AND NOT EXISTS (SELECT 1 FROM projects WHERE service_id = services.id)`, [s.id]);
      st.removedOutOfScope = out.rowCount;
    });
    // Project mới hoặc vừa đóng: kéo chi tiết ngay (không chờ lịch hằng ngày)
    const urgent = await db.many(`SELECT id FROM projects WHERE service_id=$1 AND NOT is_deleted AND (details_synced_at IS NULL OR (is_closed AND closed_at > details_synced_at))`, [s.id]);
    for (const r of urgent) await syncProjectDetails(r.id).catch((e) => console.error('Chi tiết project', r.id, e.message));
    st.detailsSynced = urgent.length;
    return st;
  });
}

// ---------- details ----------
async function syncProjectDetails(projectId) {
  const [groups, boards] = await Promise.all([
    base.call('project/get.groups', { project_id: projectId }).then((d) => d.groups || []),
    base.call('project/get.boards', { project_id: projectId }).then((d) => d.boards || []),
  ]);
  const kindOf = Object.fromEntries(boards.map((b) => [b.id, b.metatype === 'issue' ? 'issue' : 'task']));
  const prefixOf = Object.fromEntries(boards.map((b) => [b.id, b.prefix]));
  const tasks = [];
  for (let i = 0; i < boards.length; i += 8) // task/list nhận tối đa 8 board
    tasks.push(...await base.all('task/list', 'tasks', { project_id: projectId, board_id: boards.slice(i, i + 8).map((b) => b.id), include_archived: 1 }));
  const proj = await db.one('SELECT prefix FROM projects WHERE id=$1', [projectId]);

  await db.tx(async (c) => {
    for (const g of groups)
      await c.query(`INSERT INTO project_groups(id,project_id,name,color,ord,status,is_deleted,synced_at) VALUES ($1,$2,$3,$4,$5,$6,false,now())
        ON CONFLICT (id) DO UPDATE SET project_id=$2,name=$3,color=$4,ord=$5,status=$6,is_deleted=false,synced_at=now()`, [g.id, projectId, g.name, g.color, g.order, g.status]);
    await c.query('UPDATE project_groups SET is_deleted=true WHERE project_id=$1 AND NOT (id = ANY($2))', [projectId, groups.map((g) => g.id)]);
    for (const b of boards)
      await c.query(`INSERT INTO boards(id,project_id,name,prefix,metatype,status,is_deleted,synced_at) VALUES ($1,$2,$3,$4,$5,$6,false,now())
        ON CONFLICT (id) DO UPDATE SET name=$3,prefix=$4,metatype=$5,status=$6,is_deleted=false,synced_at=now()`, [b.id, projectId, b.name, b.prefix, b.metatype, b.status]);
    await c.query('UPDATE boards SET is_deleted=true WHERE project_id=$1 AND NOT (id = ANY($2))', [projectId, boards.map((b) => b.id)]);
    for (const t of tasks) {
      const prefix = (proj && proj.prefix) || prefixOf[t.board_id] || '';
      await c.query(`INSERT INTO tasks(id,project_id,board_id,kind,group_id,parent_id,counter,code,name,content,status,priority,assignee_id,owner_id,creator_id,stage_id,start_date,deadline,finished_at,url,created_at_base,updated_at_base,raw,is_deleted,synced_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,false,now())
        ON CONFLICT (id) DO UPDATE SET board_id=$3,kind=$4,group_id=$5,parent_id=$6,counter=$7,code=$8,name=$9,content=$10,status=$11,priority=$12,assignee_id=$13,owner_id=$14,creator_id=$15,stage_id=$16,
          start_date=$17,deadline=$18,finished_at=$19,url=$20,created_at_base=$21,updated_at_base=$22,raw=$23,is_deleted=false,synced_at=now()`,
        [t.id, projectId, t.board_id, kindOf[t.board_id] || 'task', t.group_id, t.parent_id, t.counter, (prefix ? prefix + '-' : '') + t.counter, t.name, t.content,
          t.status, t.priority, t.assignee_id, t.owner_id, t.creator_id, t.stage_id, ts(t.start_date), ts(t.deadline), ts(t.finished_at), t.url, ts(t.created_at), ts(t.updated_at), t]);
    }
    await c.query('UPDATE tasks SET is_deleted=true WHERE project_id=$1 AND NOT is_deleted AND NOT (id = ANY($2))', [projectId, tasks.map((t) => t.id)]);
    await c.query('UPDATE projects SET details_synced_at=now() WHERE id=$1', [projectId]);
  });
  const accepted = await syncRequestActivity(projectId);
  await writeSnapshot(projectId);
  return { groups: groups.length, boards: boards.length, tasks: tasks.length, acceptedChecked: accepted };
}

// Thời điểm tiếp nhận yêu cầu của khách: lần đầu task rời trạng thái nháp, đọc từ task/get.activity.
// Chỉ gọi cho yêu cầu đã rời nháp mà chưa có accepted_at (mỗi task 1 lần).
async function syncRequestActivity(projectId) {
  const list = await db.many(`SELECT t.id FROM tasks t JOIN project_groups g ON g.id = t.group_id
    WHERE t.project_id=$1 AND NOT t.is_deleted AND g.name=$2 AND t.status <> 0 AND t.accepted_at IS NULL AND t.activity_checked_at IS NULL`, [projectId, base.REQ_GROUP]);
  for (const { id } of list) {
    try {
      const events = [];
      let before;
      for (let i = 0; i < 5; i++) { // tối đa 500 sự kiện
        const d = await base.call('task/get.activity', { task_id: id, limit: 100, ...(before ? { before } : {}) });
        events.push(...(d.events || []));
        if (!d.has_more || !d.next_cursor) break;
        before = d.next_cursor.before;
      }
      const first = events.filter((e) => (e.changed || []).includes('status')).sort((a, b) => a.at - b.at)[0];
      await db.q('UPDATE tasks SET accepted_at=$2, activity_checked_at=now() WHERE id=$1', [id, first ? ts(first.at) : null]);
    } catch (e) { console.error('Lịch sử task', id, e.message); }
  }
  return list.length;
}

// Ghi (hoặc ghi đè) snapshot của ngày hôm nay theo giờ VN. Chỉ tính task cấp cao nhất, không tính lưu trữ.
async function writeSnapshot(projectId) {
  await db.q(`INSERT INTO project_snapshots(project_id, snap_date, total, done, done_late, overdue, in_progress, not_started, unplanned, requests, requests_pending, pct, taken_at)
    SELECT $1, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
      count(*), count(*) FILTER (WHERE t.status=10),
      count(*) FILTER (WHERE t.status=10 AND t.deadline IS NOT NULL AND (t.finished_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date > (t.deadline AT TIME ZONE 'Asia/Ho_Chi_Minh')::date),
      count(*) FILTER (WHERE t.status NOT IN (10,-1) AND (t.deadline AT TIME ZONE 'Asia/Ho_Chi_Minh')::date < (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date),
      count(*) FILTER (WHERE t.status=1), count(*) FILTER (WHERE t.status=0),
      count(*) FILTER (WHERE t.deadline IS NULL OR g.id IS NULL),
      count(*) FILTER (WHERE g.name=$2), count(*) FILTER (WHERE g.name=$2 AND t.status=0),
      CASE WHEN count(*) = 0 THEN 0 ELSE round(100.0 * count(*) FILTER (WHERE t.status=10) / count(*))::int END,
      now()
    FROM tasks t LEFT JOIN project_groups g ON g.id=t.group_id AND NOT g.is_deleted
    WHERE t.project_id=$1 AND t.kind='task' AND t.parent_id IS NULL AND NOT t.is_deleted AND t.status <> -10
    ON CONFLICT (project_id, snap_date) DO UPDATE SET total=EXCLUDED.total, done=EXCLUDED.done, done_late=EXCLUDED.done_late, overdue=EXCLUDED.overdue,
      in_progress=EXCLUDED.in_progress, not_started=EXCLUDED.not_started, unplanned=EXCLUDED.unplanned, requests=EXCLUDED.requests,
      requests_pending=EXCLUDED.requests_pending, pct=EXCLUDED.pct, taken_at=now()`, [projectId, base.REQ_GROUP]);
}

// Kéo chi tiết cho TẤT CẢ project đang mở của service đích
async function syncAllDetails(trigger = 'schedule') {
  return run('details', trigger, async () => {
    const list = await db.many(`SELECT p.id, p.name FROM projects p JOIN services s ON s.id = p.service_id
      WHERE s.name = $1 AND s.group_name = $2 AND NOT p.is_closed AND NOT p.is_deleted ORDER BY p.details_synced_at NULLS FIRST`, [cfg.serviceName, cfg.serviceGroup]);
    const st = { projects: list.length, ok: 0, failed: [], tasks: 0 };
    for (const p of list) {
      try { const r = await syncProjectDetails(p.id); st.ok++; st.tasks += r.tasks; }
      catch (e) { st.failed.push({ project: p.name, error: e.message }); console.error('Chi tiết project lỗi', p.name, e.message); }
    }
    return st;
  });
}

// Nút “Cập nhật” trên webapp: làm mới 1 project (catalog của riêng project đó + chi tiết)
async function refreshProject(projectId, trigger = 'refresh') {
  return run('project', trigger, async () => {
    const p = (await base.call('project/get', { id: projectId })).project;
    const closed = isClosedStatus(p.status);
    await db.q(`UPDATE projects SET name=$2,status=$3,is_closed=$4,
        closed_at=CASE WHEN $4 AND NOT is_closed THEN now() WHEN NOT $4 THEN NULL ELSE closed_at END,
        start_date=$5,deadline=$6,updated_at_base=$7,raw=$8,synced_at=now() WHERE id=$1`,
      [p.id, p.name, p.status, closed, ts(p.start_date), ts(p.deadline), ts(p.updated_at), p]);
    return { projectId, ...(await syncProjectDetails(projectId)) };
  });
}

module.exports = { syncCatalog, syncAllDetails, syncProjectDetails, refreshProject };
