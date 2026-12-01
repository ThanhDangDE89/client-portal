// Client Portal web: phục vụ giao diện (public/) và API theo contract/openapi.json.
//   admin.<ROOT_DOMAIN>   -> trang quản trị
//   <slug>.<ROOT_DOMAIN>  -> webapp của từng project trong service Triển khai KH
// Mọi dữ liệu frontend cần đều đi qua API ở đây; frontend không truy cập database.
// Chỉ các operation khai báo trong contract được định tuyến; request và response đều được kiểm tra theo schema.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('./lib/config');
const store = require('./lib/store');
const base = require('./lib/base-api');
const db = require('./lib/db');
const contract = require('./lib/contract');
const { langOf, msg } = require('./lib/i18n');

const PUBLIC = path.join(__dirname, 'public');
const startedAt = new Date().toISOString();
const STATIC = { '/style.css': 'style.css', '/api-client.js': 'api-client.js', '/ui.js': 'ui.js' };

function send(res, code, body, type = 'application/json; charset=utf-8', headers = {}) {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, limit = 3e6) {
  return new Promise((ok, fail) => {
    let d = '', size = 0;
    req.setEncoding('utf8');
    req.on('data', (c) => { size += c.length; if (size > limit) { fail(Object.assign(new Error('Body quá lớn'), { status: 413 })); req.destroy(); } else d += c; });
    req.on('end', () => {
      if (!d) return ok(undefined);
      try { ok(JSON.parse(d)); } catch { fail(Object.assign(new Error('Body không phải JSON hợp lệ'), { status: 400 })); }
    });
  });
}
function cookie(req, name) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|; )' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function serveFile(res, file) {
  const p = path.join(PUBLIC, file);
  if (!p.startsWith(PUBLIC) || !fs.existsSync(p)) return send(res, 404, 'Not found', 'text/plain');
  const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
  send(res, 200, fs.readFileSync(p), types[path.extname(p)] || 'application/octet-stream');
}
function hostSlug(req, url) {
  if (url.searchParams.get('portal')) return url.searchParams.get('portal');
  const host = (req.headers.host || '').split(':')[0];
  if (!host.endsWith('.' + cfg.rootDomain)) return null;
  return host.slice(0, -(cfg.rootDomain.length + 1));
}
const sessionCookie = (name, token) => ({ 'Set-Cookie': `${name}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200` });
const clearCookie = (name) => ({ 'Set-Cookie': `${name}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0` });
// Lỗi theo ngôn ngữ người dùng: err(ctx, status, key, detail)
const err = (ctx, status, key, detail) => [status, { error: msg(ctx.lang, key, detail) }];
const safeEq = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// ---------- Xác thực ----------
async function portalCtx(ctx, { auth = true, role } = {}) {
  if (!ctx.slug || ctx.slug === 'admin') return err(ctx, 404, 'portalNotFound');
  ctx.portal = await store.getPortal(ctx.slug);
  if (!ctx.portal || ctx.portal.is_deleted) return err(ctx, 404, 'portalNotFound');
  if (!auth) return null;
  const s = await store.getSession(cookie(ctx.req, 'cp_' + ctx.slug));
  if (!s || s.slug !== ctx.slug) return err(ctx, 401, 'notLoggedIn');
  if (ctx.portal.is_closed) return err(ctx, 401, 'portalClosed');
  if (role && s.role !== role) return err(ctx, 403, 'managerOnly');
  ctx.session = s;
  return null;
}
async function adminCtx(ctx) {
  const bearer = (ctx.req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (bearer && cfg.adminPassword && safeEq(bearer, cfg.adminPassword)) return null; // dùng cho run.sh
  const s = await store.getSession(cookie(ctx.req, 'cp_admin'));
  return s && s.role === 'admin' ? null : err(ctx, 401, 'notLoggedIn');
}

// ---------- Handler theo operationId của contract ----------
const handlers = {
  async health(ctx) {
    const out = { ok: true, startedAt, db: 'ok' };
    try { await db.q('SELECT 1'); } catch (e) { out.ok = false; out.db = e.message; }
    const pl = await db.one(`SELECT updated_at FROM app_state WHERE key='pipeline'`).catch(() => null);
    out.pipelineHeartbeat = pl ? pl.updated_at : null;
    if (ctx.url.searchParams.get('deep') === '1') {
      try { await base.call('ping'); out.baseApi = 'ok'; } catch (e) { out.ok = false; out.baseApi = e.message; }
    }
    return [out.ok ? 200 : 503, out];
  },
  getContract: async () => [200, contract.spec],

  async getPortalMeta(ctx) {
    const e = await portalCtx(ctx, { auth: false }); if (e) return e;
    const p = ctx.portal;
    return [200, { slug: p.slug, name: p.display_name, color: p.color, logo: p.display_name[0]?.toUpperCase() || '?', closed: p.is_closed }];
  },
  async portalLogin(ctx) {
    const e = await portalCtx(ctx, { auth: false }); if (e) return e;
    if (ctx.portal.is_closed) return err(ctx, 403, 'portalClosed');
    const role = await store.login(ctx.slug, ctx.body.password);
    if (!role) return err(ctx, 401, 'wrongPassword');
    return [200, { role }, sessionCookie('cp_' + ctx.slug, await store.createSession(ctx.slug, role))];
  },
  async portalLogout(ctx) {
    const e = await portalCtx(ctx, { auth: false }); if (e) return e;
    await store.deleteSession(cookie(ctx.req, 'cp_' + ctx.slug));
    return [200, { ok: true }, clearCookie('cp_' + ctx.slug)];
  },
  async getPortalView(ctx) {
    const e = await portalCtx(ctx); if (e) return e;
    return [200, await store.portalView(ctx.slug, ctx.session.role)];
  },
  async refreshPortal(ctx) {
    const e = await portalCtx(ctx); if (e) return e;
    try { return [200, await store.refreshPortal(ctx.slug)]; }
    catch (x) { console.error('Không lấy được dữ liệu Base:', x.message); return [200, { status: 'failed', message: msg(ctx.lang, 'refreshFailed') }]; }
  },
  async getRequestOptions(ctx) {
    const e = await portalCtx(ctx); if (e) return e;
    try { return [200, await base.requestOptions(ctx.portal.project_id)]; } catch (x) { return err(ctx, 502, 'baseReadFailed', x.message); }
  },
  async createRequest(ctx) {
    const e = await portalCtx(ctx); if (e) return e;
    const r = await base.createRequest(ctx.portal.project_id, ctx.body);
    if (r.errorKey) return err(ctx, r.upstream ? 502 : 400, r.errorKey, r.detail);
    require('./pipeline/sync').refreshProject(ctx.portal.project_id, 'request').catch(() => {});
    return [200, { code: r.code, duplicate: !!r.duplicate, ...(r.taskId ? { taskId: r.taskId } : {}) }];
  },
  async createPage(ctx) {
    const e = await portalCtx(ctx, { role: 'manager' }); if (e) return e;
    const r = await store.addPage(ctx.slug, ctx.body);
    return r.errorKey ? err(ctx, 400, r.errorKey, r.detail) : [201, { id: r.id }];
  },
  async deletePage(ctx) {
    const e = await portalCtx(ctx, { role: 'manager' }); if (e) return e;
    return (await store.deletePage(ctx.slug, ctx.params.pageId)) ? [200, { ok: true }] : err(ctx, 404, 'pageNotFound');
  },

  async adminLogin(ctx) {
    if (!cfg.adminPassword || !safeEq(ctx.body.password, cfg.adminPassword)) return err(ctx, 401, 'wrongPassword');
    return [200, { ok: true }, sessionCookie('cp_admin', await store.createSession('admin', 'admin'))];
  },
  async adminLogout(ctx) {
    await store.deleteSession(cookie(ctx.req, 'cp_admin'));
    return [200, { ok: true }, clearCookie('cp_admin')];
  },
  async getAdminOverview(ctx) {
    const e = await adminCtx(ctx); if (e) return e;
    return [200, await store.adminOverview()];
  },
  async getAdminDashboard(ctx) {
    const e = await adminCtx(ctx); if (e) return e;
    return [200, await store.adminDashboard()];
  },
  async getProjectInsights(ctx) {
    const e = await adminCtx(ctx); if (e) return e;
    if (!(await store.projectExists(ctx.params.projectId))) return err(ctx, 404, 'projectNotFound');
    return [200, await store.projectInsights(ctx.params.projectId)];
  },
  async listPipelineRuns(ctx) {
    const e = await adminCtx(ctx); if (e) return e;
    return [200, await store.pipelineRuns(parseInt(ctx.url.searchParams.get('page'), 10) || 1)];
  },
  async requestPipelineRun(ctx) {
    const e = await adminCtx(ctx); if (e) return e;
    await store.requestSync(ctx.body.job);
    return [202, { queued: true }];
  },
};
// Contract và handler phải khớp nhau: thiếu bên nào thì không khởi động
for (const op of contract.operations) if (!handlers[op.id]) throw new Error('Thiếu handler cho operation ' + op.id);
for (const id of Object.keys(handlers)) if (!contract.operations.some((o) => o.id === id)) throw new Error('Handler ngoài contract: ' + id);

async function handleApi(req, res, url, slug) {
  const m = contract.match(req.method, url.pathname);
  const lang = langOf(req);
  if (m.status === 404) return send(res, 404, { error: msg(lang, 'noApi') });
  if (m.status === 405) return send(res, 405, { error: msg(lang, 'methodNotAllowed') }, undefined, { Allow: m.allow.join(', ') });
  const ctx = { req, url, slug, lang, params: m.params };
  try { ctx.body = await readBody(req); } catch (e) { return send(res, e.status || 400, { error: msg(lang, e.status === 413 ? 'bodyTooLarge' : 'badJson') }); }
  const bad = contract.checkRequest(m.op, ctx.body);
  if (bad) return send(res, 400, { error: msg(lang, 'badRequest', bad) });
  const [status, body, headers] = await handlers[m.op.id](ctx);
  const violation = contract.checkResponse(m.op, status, body);
  if (violation) {
    console.error(`[contract] ${m.op.id} ${status}: ${violation}`);
    return send(res, 500, { error: msg(lang, 'badResponse', violation) });
  }
  send(res, status, body, undefined, headers);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (STATIC[url.pathname]) return serveFile(res, STATIC[url.pathname]);
    const slug = hostSlug(req, url);
    if (url.pathname === '/readyz' || url.pathname.startsWith('/api/')) return await handleApi(req, res, url, slug);
    return serveFile(res, !slug || slug === 'admin' ? 'admin.html' : 'portal.html');
  } catch (e) {
    console.error(e);
    send(res, 500, { error: msg(langOf(req), 'serverError') });
  }
});

(async () => {
  await db.waitReady();
  await db.migrate();
  server.listen(cfg.port, () => {
    console.log(`Client Portal web đang chạy (cổng ${cfg.port}), contract ${contract.spec.info.version} với ${contract.operations.length} operation`);
    if (!cfg.adminPassword) console.warn('  ! Chưa có ADMIN_PASSWORD trong .env. Chạy ./run.sh để sinh.');
  });
})().catch((e) => { console.error('Không khởi động được:', e.message); process.exit(1); });

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
