// Đọc contract OpenAPI (contract/openapi.json): định tuyến theo operationId,
// kiểm tra request body và response theo schema. Server không phục vụ operation nào ngoài contract.
const fs = require('fs');
const path = require('path');
const Ajv = require('ajv/dist/2020');
const addFormats = require('ajv-formats');

const SPEC_FILE = path.join(__dirname, '..', 'contract', 'openapi.json');
const spec = JSON.parse(fs.readFileSync(SPEC_FILE, 'utf8'));

const ajv = new Ajv({ strict: false, allErrors: true });
addFormats(ajv);
// Đăng ký cả tài liệu để "$ref": "#/components/..." trỏ được vào components
const rewrite = (o) => JSON.parse(JSON.stringify(o).replace(/"#\/components\//g, '"openapi#/components/'));
ajv.addSchema({ $id: 'openapi', components: rewrite(spec.components) });

const resolve = (o) => (o && o.$ref ? o.$ref.replace('#/', '').split('/').reduce((a, k) => a[k], spec) : o);
const compile = (schema) => (schema ? ajv.compile(rewrite(schema)) : null);

const operations = [];
for (const [p, item] of Object.entries(spec.paths)) {
  const names = [];
  const re = new RegExp('^' + p.replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
  for (const [method, op] of Object.entries(item)) {
    const reqSchema = op.requestBody && op.requestBody.content['application/json'].schema;
    const responses = {};
    for (const [code, r] of Object.entries(op.responses)) {
      const rr = resolve(r);
      responses[code] = compile(rr.content && rr.content['application/json'] && rr.content['application/json'].schema);
    }
    operations.push({ id: op.operationId, method: method.toUpperCase(), path: p, re, names, validateBody: compile(reqSchema), bodyRequired: !!(op.requestBody && op.requestBody.required), responses });
  }
}

// → { op, params } | { status: 404|405 }
function match(method, pathname) {
  const byPath = operations.filter((o) => o.re.test(pathname));
  if (!byPath.length) return { status: 404 };
  const op = byPath.find((o) => o.method === method);
  if (!op) return { status: 405, allow: byPath.map((o) => o.method) };
  const m = op.re.exec(pathname);
  return { op, params: Object.fromEntries(op.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
}

const fmt = (errs) => (errs || []).map((e) => `${e.instancePath || '(body)'} ${e.message}`).join('; ');

function checkRequest(op, body) {
  if (!op.validateBody) return null;
  if (body === undefined) return op.bodyRequired ? 'Thiếu body JSON' : null;
  return op.validateBody(body) ? null : fmt(op.validateBody.errors);
}
function checkResponse(op, status, body) {
  if (!(String(status) in op.responses)) return `Mã ${status} không khai báo trong contract cho ${op.id}`;
  const v = op.responses[status];
  if (!v) return null;
  const json = JSON.parse(JSON.stringify(body)); // Date → chuỗi như khi gửi đi
  return v(json) ? null : fmt(v.errors);
}

module.exports = { spec, operations, match, checkRequest, checkResponse };
