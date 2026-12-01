// Đọc cấu hình từ .env (không cần thư viện). Biến môi trường thật được ưu tiên.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const file = path.join(ROOT, '.env');
const env = {};
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const get = (k, d) => process.env[k] ?? (env[k] !== undefined && env[k] !== '' ? env[k] : d);

module.exports = {
  ROOT,
  port: Number(get('PORT', 4000)),
  rootDomain: get('ROOT_DOMAIN', 'localhost'),
  apiHost: get('BASE_API_HOST', 'https://extapis.base.vn'),
  apiUser: get('BASE_API_USER', 'mytest01'),
  serviceGroup: get('BASE_SERVICE_GROUP', 'Data'),
  serviceName: get('BASE_SERVICE_NAME', 'Triển khai KH'),
  tokenFile: path.resolve(ROOT, get('BASE_TOKEN_FILE', 'token/base_v3_project')),
  embedAllow: get('EMBED_ALLOW', 'docs.google.com,lookerstudio.google.com,www.figma.com,www.youtube.com,base.vn').split(',').map((s) => s.trim()).filter(Boolean),
  adminPassword: get('ADMIN_PASSWORD', ''),
  dataDir: path.join(ROOT, 'data'),
  databaseUrl: get('DATABASE_URL', `postgres://${get('POSTGRES_USER', 'portal')}:${get('POSTGRES_PASSWORD', '')}@localhost:${get('POSTGRES_PORT', 55434)}/${get('POSTGRES_DB', 'portal')}`),
  // Pipeline
  apiPerMinute: Number(get('BASE_API_RATE_PER_MIN', 15)),          // trần gọi API của pipeline (Base: 200/10 phút/token)
  refreshCooldownSec: Number(get('REFRESH_COOLDOWN_SEC', 120)),    // nút Cập nhật: mỗi project tối đa 1 lần / khoảng này
};
