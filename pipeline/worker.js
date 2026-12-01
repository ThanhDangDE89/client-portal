// Pipeline chạy ngầm, độc lập với webapp. KHÔNG chạy theo lịch:
//   - nhận yêu cầu từ nút "Đồng bộ dữ liệu" ở trang quản trị (bảng sync_requests): catalog rồi details
//   - nhận yêu cầu làm mới 1 dự án từ subdomain
//   - lần khởi động đầu tiên khi database còn trống thì tự kéo 1 lần
// Các job chạy tuần tự trong 1 hàng đợi để không vượt hạn mức API của Base.
const cfg = require('../lib/config');
const db = require('../lib/db');
const sync = require('./sync');

const queue = [];
let busy = false, current = null;
const log = (...a) => console.log(`[${new Date().toLocaleString('vi-VN')}]`, ...a);

function enqueue(job, trigger, projectId) {
  if (queue.some((j) => j.job === job && j.projectId === projectId) || (current && current.job === job && current.projectId === projectId && job !== 'project')) return;
  queue.push({ job, trigger, projectId });
  pump();
}
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    current = queue.shift();
    const { job, trigger, projectId } = current;
    log(`Bắt đầu ${job}${projectId ? ' ' + projectId : ''} (${trigger})`);
    await heartbeat();
    try {
      const r = job === 'catalog' ? await sync.syncCatalog(trigger)
        : job === 'details' ? await sync.syncAllDetails(trigger)
        : await sync.refreshProject(projectId, trigger);
      log(`Xong ${job}:`, JSON.stringify(r));
    } catch (e) { log(`Lỗi ${job}:`, e.message); }
  }
  current = null; busy = false;
  await heartbeat();
}

async function heartbeat() {
  await db.q(`INSERT INTO app_state(key,value,updated_at) VALUES ('pipeline',$1,now()) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=now()`,
    [{ pid: process.pid, running: current, queued: queue.length, apiPerMinute: cfg.apiPerMinute }]).catch(() => {});
}

async function tick() {
  // Yêu cầu từ trang quản trị
  const reqs = await db.many(`UPDATE sync_requests SET picked_at=now() WHERE picked_at IS NULL RETURNING job, project_id`).catch(() => []);
  reqs.forEach((r) => enqueue(r.job, 'manual', r.project_id || undefined));
  await heartbeat();
}

(async () => {
  await db.waitReady();
  await db.migrate();
  // Lần chạy dở của tiến trình trước (bị tắt/khởi động lại giữa chừng)
  await db.q(`UPDATE sync_runs SET status='failed', finished_at=now(), error='Bị gián đoạn do pipeline khởi động lại' WHERE status='running'`);
  log(`Pipeline khởi động: chỉ chạy khi có yêu cầu, tối đa ${cfg.apiPerMinute} lần gọi API/phút`);
  // Database chưa từng đồng bộ thành công → kéo 1 lần để có dữ liệu ban đầu
  const ok = await db.one(`SELECT 1 FROM sync_runs WHERE job='details' AND status='succeeded' LIMIT 1`);
  if (!ok) { enqueue('catalog', 'startup'); enqueue('details', 'startup'); }
  setInterval(() => tick().catch((e) => log('tick lỗi', e.message)), 15e3);
})().catch((e) => { console.error('Pipeline không khởi động được:', e); process.exit(1); });

process.on('SIGTERM', () => { log('Dừng pipeline'); process.exit(0); });
process.on('SIGINT', () => process.exit(0));
