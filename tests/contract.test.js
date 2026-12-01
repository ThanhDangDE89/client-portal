// Kiểm tra contract giữa frontend và backend. Chạy trong container web: ./run.sh --test
//  1. Tĩnh: frontend chỉ gọi API qua public/api-client.js; mọi đường dẫn trong client có trong contract;
//     mọi operation có hàm client (trừ health/getContract dành cho vận hành).
//  2. Động: gọi thật từng operation, kiểm tra mã trả về và body theo schema trong contract.
// Không ghi lên Base: bỏ qua phần tạo task thật (createRequest chỉ thử dữ liệu sai).
const fs = require('fs');
const path = require('path');
const contract = require('../lib/contract');
const cfg = require('../lib/config');

const BASE = process.env.TEST_BASE_URL || `http://localhost:${cfg.port}`;
const results = [];
const ok = (name, cond, detail = '') => results.push({ name, pass: !!cond, detail });

// ---------- 1. Kiểm tra tĩnh ----------
const pub = path.join(__dirname, '..', 'public');
for (const f of fs.readdirSync(pub).filter((x) => /\.(html|js)$/.test(x) && x !== 'api-client.js')) {
  const src = fs.readFileSync(path.join(pub, f), 'utf8');
  ok(`${f}: không gọi fetch/api trực tiếp`, !/fetch\(|['"`]\/api\//.test(src));
}
const client = fs.readFileSync(path.join(pub, 'api-client.js'), 'utf8');
// Lấy đường dẫn từ mỗi lời gọi call('METHOD', '<path>' + id(x) + '<path>'...): phần ghép biến thay bằng 'x', bỏ query
const used = [...client.matchAll(/call\('(\w+)', ([^\n]+?)(?:, \w+)?\),?\n/g)].map((m) => {
  const path = m[2].replace(/'\s*\+\s*[^']+?\s*\+\s*'/g, 'x').replace(/'\s*\+\s*[^']*$/, "x'").match(/'([^']+)'/)[1].split('?')[0];
  return { method: m[1], path };
});
for (const u of used) {
  const m = contract.match(u.method, u.path);
  ok(`client ${u.method} ${u.path} có trong contract`, m.op, m.status ? 'HTTP ' + m.status : '');
}
const clientOps = [...client.matchAll(/(\w+): \(.*?\) => call/g)].map((m) => m[1]);
for (const op of contract.operations) if (!['health', 'getContract'].includes(op.id)) ok(`operation ${op.id} có hàm trong api-client.js`, clientOps.includes(op.id));

// ---------- 2. Kiểm tra động ----------
async function req(opId, { method, url, body, cookie, headers = {}, expect }) {
  const r = await fetch(BASE + url, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => null);
  const op = contract.operations.find((o) => o.id === opId);
  const v = contract.checkResponse(op, r.status, data);
  ok(`${opId} ${method} ${url} → ${r.status}`, (expect ? r.status === expect : true) && !v, v || (expect && r.status !== expect ? `mong đợi ${expect}, nhận ${r.status}: ${JSON.stringify(data).slice(0, 200)}` : ''));
  return { status: r.status, data, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}

(async () => {
  await req('health', { method: 'GET', url: '/readyz', expect: 200 });
  await req('getContract', { method: 'GET', url: '/api/v1/openapi.json', expect: 200 });
  // Admin
  await req('getAdminOverview', { method: 'GET', url: '/api/v1/admin/overview', expect: 401 });
  await req('adminLogin', { method: 'POST', url: '/api/v1/admin/session', body: { password: 'sai' }, expect: 401 });
  const bad = await fetch(BASE + '/api/v1/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pw: 1 }) });
  ok('Request sai schema bị từ chối 400', bad.status === 400);
  ok('Đường dẫn ngoài contract trả 404', (await fetch(BASE + '/api/v1/khong-co')).status === 404);
  ok('Phương thức ngoài contract trả 405', (await fetch(BASE + '/api/v1/admin/overview', { method: 'PUT' })).status === 405);
  const a = await req('adminLogin', { method: 'POST', url: '/api/v1/admin/session', body: { password: cfg.adminPassword }, expect: 200 });
  const ov = await req('getAdminOverview', { method: 'GET', url: '/api/v1/admin/overview', cookie: a.cookie, expect: 200 });
  await req('getAdminOverview', { method: 'GET', url: '/api/v1/admin/overview', headers: { Authorization: 'Bearer ' + cfg.adminPassword }, expect: 200 });
  await req('requestPipelineRun', { method: 'POST', url: '/api/v1/admin/pipeline/runs', cookie: a.cookie, body: { job: 'khac' }, expect: 400 });
  await req('getAdminDashboard', { method: 'GET', url: '/api/v1/admin/dashboard', expect: 401 });
  const dash = await req('getAdminDashboard', { method: 'GET', url: '/api/v1/admin/dashboard', cookie: a.cookie, expect: 200 });
  const pid = dash.data && dash.data.projects[0] && dash.data.projects[0].projectId;
  if (pid) await req('getProjectInsights', { method: 'GET', url: '/api/v1/admin/projects/' + pid + '/insights', cookie: a.cookie, expect: 200 });
  await req('getProjectInsights', { method: 'GET', url: '/api/v1/admin/projects/khong-co/insights', cookie: a.cookie, expect: 404 });
  const rp = await req('listPipelineRuns', { method: 'GET', url: '/api/v1/admin/pipeline/runs?page=1', cookie: a.cookie, expect: 200 });
  ok('Lịch sử pipeline tối đa 10 dòng/trang', rp.data && rp.data.items.length <= 10 && rp.data.pageSize === 10);
  if (rp.data && rp.data.pages > 1) {
    const r2 = await req('listPipelineRuns', { method: 'GET', url: '/api/v1/admin/pipeline/runs?page=2', cookie: a.cookie, expect: 200 });
    ok('Trang 2 khác trang 1', r2.data.items[0] && r2.data.items[0].id !== rp.data.items[0].id);
  }
  // Thông báo lỗi theo ngôn ngữ người dùng (X-Lang)
  const en = await (await fetch(BASE + '/api/v1/admin/overview', { headers: { 'X-Lang': 'en' } })).json();
  const vi = await (await fetch(BASE + '/api/v1/admin/overview', { headers: { 'X-Lang': 'vi' } })).json();
  ok('Lỗi trả theo X-Lang (en/vi)', en.error === 'Not signed in' && vi.error === 'Chưa đăng nhập', JSON.stringify([en, vi]));
  const P = ov.data && ov.data.portals.find((p) => !p.isClosed && !p.isDeleted);
  if (!P) ok('Có ít nhất 1 portal đang mở để test', false, 'chưa có portal');
  else {
    const q = '?portal=' + P.slug;
    await req('getPortalMeta', { method: 'GET', url: '/api/v1/portal/meta' + q, expect: 200 });
    await req('getPortalMeta', { method: 'GET', url: '/api/v1/portal/meta?portal=khong-ton-tai', expect: 404 });
    await req('getPortalView', { method: 'GET', url: '/api/v1/portal' + q, expect: 401 });
    await req('portalLogin', { method: 'POST', url: '/api/v1/portal/session' + q, body: { password: 'sai' }, expect: 401 });
    const c = await req('portalLogin', { method: 'POST', url: '/api/v1/portal/session' + q, body: { password: P.password }, expect: 200 });
    const m = await req('portalLogin', { method: 'POST', url: '/api/v1/portal/session' + q, body: { password: P.managerKey }, expect: 200 });
    ok('Vai trò khách = customer, mã quản lý = manager', c.data.role === 'customer' && m.data.role === 'manager');
    await req('getPortalView', { method: 'GET', url: '/api/v1/portal' + q, cookie: c.cookie, expect: 200 });
    await req('refreshPortal', { method: 'POST', url: '/api/v1/portal/refresh' + q, cookie: c.cookie, expect: 200 });
    await req('getRequestOptions', { method: 'GET', url: '/api/v1/portal/request-options' + q, cookie: c.cookie, expect: 200 });
    await req('createRequest', { method: 'POST', url: '/api/v1/portal/requests' + q, cookie: c.cookie, body: { type: 'task', title: '   ', requester: 'x' }, expect: 400 });
    await req('createPage', { method: 'POST', url: '/api/v1/portal/pages' + q, cookie: c.cookie, body: { name: 'x', type: 'html', html: '<p>x</p>' }, expect: 403 });
    await req('createPage', { method: 'POST', url: '/api/v1/portal/pages' + q, cookie: m.cookie, body: { name: 'x', type: 'embed', url: 'https://evil.example/x' }, expect: 400 });
    const pg = await req('createPage', { method: 'POST', url: '/api/v1/portal/pages' + q, cookie: m.cookie, body: { name: 'Test contract', type: 'html', html: '<p>x</p>' }, expect: 201 });
    if (pg.data && pg.data.id) {
      await req('deletePage', { method: 'DELETE', url: '/api/v1/portal/pages/' + pg.data.id + q, cookie: m.cookie, expect: 200 });
      await req('deletePage', { method: 'DELETE', url: '/api/v1/portal/pages/' + pg.data.id + q, cookie: m.cookie, expect: 404 });
    }
    await req('portalLogout', { method: 'DELETE', url: '/api/v1/portal/session' + q, cookie: c.cookie, expect: 200 });
    await req('getPortalView', { method: 'GET', url: '/api/v1/portal' + q, cookie: c.cookie, expect: 401 });
  }
  await req('adminLogout', { method: 'DELETE', url: '/api/v1/admin/session', cookie: a.cookie, expect: 200 });

  const failed = results.filter((r) => !r.pass);
  for (const r of results) console.log(`${r.pass ? '  ok  ' : '  FAIL'} ${r.name}${r.detail ? '  — ' + r.detail : ''}`);
  console.log(`\n${results.length - failed.length}/${results.length} đạt`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
