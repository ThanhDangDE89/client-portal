// Gọi API Base Project (<BASE_API_HOST>/project/v1). Token chỉ dùng phía server.
// Có bộ giới hạn tốc độ: Base cho 200 lần/10 phút mỗi token và 1000 lần/giờ mỗi workspace.
const fs = require('fs');
const cfg = require('./config');

const REQ_GROUP = 'Yêu cầu từ khách hàng';
const token = () => fs.readFileSync(cfg.tokenFile, 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Giới hạn: tối đa cfg.apiPerMinute lần gọi trong 60 giây trượt
const stamps = [];
async function throttle() {
  for (;;) {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 60e3) stamps.shift();
    if (stamps.length < cfg.apiPerMinute) { stamps.push(now); return; }
    await sleep(60e3 - (now - stamps[0]) + 50);
  }
}
let callCount = 0;
const stats = () => ({ calls: callCount });

async function call(endpoint, body = {}, { retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    await throttle();
    callCount++;
    let res, data;
    try {
      res = await fetch(`${cfg.apiHost}/project/v1/${endpoint}`, {
        method: 'POST',
        headers: { 'X-API-TOKEN': token(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: cfg.apiUser, ...body }),
        signal: AbortSignal.timeout(30e3),
      });
      data = await res.json().catch(() => ({}));
    } catch (e) {
      if (attempt < retries) { await sleep(2000 * 2 ** attempt); continue; } // lỗi mạng: thử lại
      throw new Error(`Base API ${endpoint}: ${e.message}`);
    }
    if (data.status === 1) return data;
    // Quá hạn mức: chờ theo Retry-After rồi thử lại
    if (res.status === 429 && attempt < retries) {
      const wait = Number(res.headers.get('retry-after') || data.retry_after || 60);
      console.warn(`Base API bị giới hạn (${data.scope || '?'}), chờ ${wait}s`);
      await sleep(Math.min(wait, 900) * 1000); continue;
    }
    if (res.status >= 500 && attempt < retries) { await sleep(2000 * 2 ** attempt); continue; }
    const err = new Error(`Base API ${endpoint}: ${data.error || 'HTTP ' + res.status}`);
    err.code = data.error; err.details = data.errors; err.http = res.status;
    throw err;
  }
}
async function all(endpoint, key, body) {
  const out = [];
  for (let page = 0; ; page++) {
    const d = await call(endpoint, { ...body, page, limit: 200 });
    out.push(...(d[key] || []));
    if (!d.has_more) return out;
  }
}

// Danh sách lựa chọn cho form giao việc (theo các trường của task/create)
async function requestOptions(projectId) {
  const [p, groups, tasks] = await Promise.all([
    call('project/get', { id: projectId }).then((d) => d.project),
    call('project/get.groups', { project_id: projectId }).then((d) => d.groups || []),
    all('task/list', 'tasks', { project_id: projectId }),
  ]);
  const st = await call('service/get.stages', { id: p.service_id }).then((d) => d.stages || []).catch(() => []);
  const users = [...new Set([p.creator_id, ...(p.owners || []), ...(p.followers || []), ...tasks.flatMap((t) => [t.assignee_id, t.owner_id])].filter(Boolean))];
  const group = groups.find((g) => g.name.trim().toLowerCase() === REQ_GROUP.toLowerCase());
  return {
    creatorId: p.creator_id,
    group: group ? { id: group.id, name: group.name } : null,
    users: users.map((id) => ({ id, name: 'user #' + id })),
    parents: tasks.filter((t) => !t.parent_id && t.status !== 10).map((t) => ({ id: t.id, name: (p.prefix ? p.prefix + '-' : '') + t.counter + ' · ' + t.name })),
    stages: st.map((s) => ({ id: s.id, name: s.name })),
  };
}

// Khách hàng giao việc: tạo task trong nhóm “Yêu cầu từ khách hàng”
const esc = (x) => String(x).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const unix = (d, h) => (d ? Math.floor(new Date(`${d}T${h}:00+07:00`).getTime() / 1000) : undefined);

async function createRequest(projectId, f) {
  const opt = await requestOptions(projectId);
  if (!opt.group) return { errorKey: 'noRequestGroup' };
  const boards = (await call('project/get.boards', { project_id: projectId })).boards || [];
  const board = boards.find((b) => b.metatype === 'tasks'); // API chỉ nhận board Tasks
  const name = (f.type === 'issue' ? '[Issue] ' : '') + f.title.trim();
  const requester = f.requester.trim();
  const userOk = (id) => (id && opt.users.some((u) => String(u.id) === String(id)) ? Number(id) : undefined);
  const body = {
    project_id: projectId,
    board_id: board && board.id,
    group_id: opt.group.id,
    name,
    content: `<p>Người yêu cầu: ${esc(requester)}</p>${f.content ? `<p>${esc(f.content).replace(/\n/g, '<br>')}</p>` : ''}<p><i>Gửi từ Client Portal</i></p>`,
    assignee_id: userOk(f.assigneeId) || opt.creatorId,
    owner_id: userOk(f.ownerId) || opt.creatorId,
    start_date: unix(f.startDate, '08:00'),
    deadline: unix(f.deadline, '17:00'),
    priority: f.priority !== '' && f.priority != null && [-1, 0, 1, 2, 3].includes(Number(f.priority)) ? Number(f.priority) : undefined,
    parent_id: opt.parents.some((x) => x.id === f.parentId) ? f.parentId : undefined,
    stage_id: opt.stages.some((x) => x.id === f.stageId) ? f.stageId : undefined,
  };
  if (body.start_date && body.deadline && body.deadline < body.start_date) return { errorKey: 'deadlineBeforeStart' };
  try {
    // Kiểm tra trước khi ghi: cùng tên, cùng người yêu cầu, còn chờ tiếp nhận thì không tạo thêm
    const same = await call('task/list', { project_id: projectId, group_id: opt.group.id, search: name, status: 0, limit: 50 });
    const dup = (same.tasks || []).find((t) => t.name === name && (t.content || '').includes('Người yêu cầu: ' + esc(requester)));
    if (dup) return { ok: true, duplicate: true, code: 'REQ-' + dup.counter };
    const d = await call('task/create', body, { retries: 0 }); // không tự thử lại lệnh tạo để tránh tạo trùng
    return { ok: true, code: 'REQ-' + d.task.counter, taskId: d.task.id };
  } catch (e) {
    console.error('Tạo yêu cầu lỗi:', e.message, e.details || '');
    if (e.code === 'invalid_data') return { errorKey: 'invalidData', detail: Object.values(e.details || {}).join('; ') };
    return { errorKey: 'requestUpstream', upstream: true };
  }
}

module.exports = { REQ_GROUP, call, all, stats, requestOptions, createRequest };
