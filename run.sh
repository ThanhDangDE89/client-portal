#!/usr/bin/env bash
#
# Cách duy nhất để chạy Client Portal: docker compose (postgres + web + pipeline).
#
#     ./run.sh                  # build lại image và chạy toàn bộ, chờ tới khi sẵn sàng
#     ./run.sh --status         # trạng thái các container + /readyz
#     ./run.sh --logs [service] # theo dõi log (web | pipeline | postgres)
#     ./run.sh --sync [job]     # yêu cầu pipeline chạy ngay qua API: catalog (mặc định) | details
#     ./run.sh --test           # kiểm tra contract API giữa frontend và backend
#     ./run.sh --psql           # mở psql vào database (chỉ để vận hành/điều tra)
#     ./run.sh --stop           # dừng, giữ container và dữ liệu
#     ./run.sh --down           # xoá container, GIỮ dữ liệu (volume)
#     ./run.sh --fresh          # tạo lại container từ đầu, giữ dữ liệu
#     ./run.sh --clean          # XOÁ database (portal, mật khẩu, page, dữ liệu đã kéo) rồi chạy lại
#
# Chạy được trên Git Bash (Windows), macOS, Linux. Chỉ cần Docker + Docker Compose v2.

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export MSYS_NO_PATHCONV=1

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then BOLD=$'\033[1m'; RED=$'\033[31m'; GREEN=$'\033[32m'; YELLOW=$'\033[33m'; RESET=$'\033[0m'
else BOLD=''; RED=''; GREEN=''; YELLOW=''; RESET=''; fi
step() { printf '%s==> %s%s\n' "$BOLD" "$1" "$RESET"; }
info() { printf '    %s\n' "$1"; }
warn() { printf '%s    ! %s%s\n' "$YELLOW" "$1" "$RESET"; }
fail() { printf '%s!!  %s%s\n' "$RED" "$1" "$RESET" >&2; exit 1; }
ok()   { printf '%s    ok %s%s\n' "$GREEN" "$1" "$RESET"; }

ACTION=up; ARG=''; FRESH=0
case "${1:-}" in
  '') ;;
  --status) ACTION=status ;; --stop) ACTION=stop ;; --down) ACTION=down ;; --psql) ACTION=psql ;; --test) ACTION=test ;;
  --logs) ACTION=logs; ARG="${2:-}" ;; --sync) ACTION=sync; ARG="${2:-catalog}" ;;
  --fresh) FRESH=1 ;; --clean) ACTION=clean ;;
  -h|--help) sed -n '2,18p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
  *) fail "tuỳ chọn không hợp lệ: $1 (xem --help)" ;;
esac

command -v docker >/dev/null 2>&1 || fail "chưa cài Docker"
docker compose version >/dev/null 2>&1 || fail "cần Docker Compose v2"
docker info >/dev/null 2>&1 || fail "Docker chưa chạy. Mở Docker Desktop rồi chạy lại."
dc() { docker compose "$@"; }

env_value() { { sed 's/#.*//' .env 2>/dev/null | grep -E "^[[:space:]]*$1=" | tail -1 | cut -d= -f2- | tr -d '[:space:]'; } || true; }
set_env() { if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '\n%s=%s\n' "$1" "$2" >> .env; fi; }
rand() { head -c 18 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=\r\n'; }
PORT="$(env_value PORT)"; PORT="${PORT:-4000}"
ready() { curl -fsS -m 3 "http://localhost:$PORT/readyz" 2>/dev/null; }

case "$ACTION" in
  status) step "Trạng thái"; dc ps -a; if r="$(ready)"; then ok "web sẵn sàng: $r"; else warn "web chưa sẵn sàng"; fi; exit 0 ;;
  stop) step "Dừng"; dc stop; ok "đã dừng, dữ liệu giữ nguyên"; exit 0 ;;
  down) step "Xoá container (giữ dữ liệu)"; dc down; ok "xong"; exit 0 ;;
  logs) exec docker compose logs -f --tail 100 $ARG ;;
  psql) exec docker compose exec postgres psql -U "$(env_value POSTGRES_USER)" -d "$(env_value POSTGRES_DB)" ;;
  test) step "Kiểm tra contract API"; exec docker compose exec -T web node tests/contract.test.js ;;
  sync)
    case "$ARG" in catalog|details) ;; *) fail "job phải là catalog hoặc details" ;; esac
    curl -fsS -m 10 -X POST "http://localhost:$PORT/api/v1/admin/pipeline/runs" \
      -H "Authorization: Bearer $(env_value ADMIN_PASSWORD)" -H 'Content-Type: application/json' \
      -d "{\"job\":\"$ARG\"}" >/dev/null || fail "API không nhận yêu cầu (app đã chạy chưa?)"
    ok "đã gửi yêu cầu chạy $ARG, xem tiến độ: ./run.sh --logs pipeline"; exit 0 ;;
  clean)
    step "Xoá database"
    printf '    Xoá TOÀN BỘ dữ liệu (portal, mật khẩu, page, dữ liệu Base đã kéo)? Gõ "xoa" để xác nhận: '; read -r a
    [ "$a" = "xoa" ] || fail "đã huỷ"
    dc down -v; ok "đã xoá volume" ;;
esac

# ── up ──
step "Chuẩn bị .env"
[ -f .env ] || { cp .env.example .env; info "đã tạo .env từ .env.example"; }
# Bổ sung các khoá mới có trong .env.example mà .env còn thiếu
while IFS= read -r line; do
  k="${line%%=*}"; [[ "$line" =~ ^[A-Z0-9_]+= ]] || continue
  grep -qE "^$k=" .env || { echo "$line" >> .env; info "thêm $k vào .env"; }
done < .env.example
[ -n "$(env_value ADMIN_PASSWORD)" ] || { set_env ADMIN_PASSWORD "$(rand)"; warn "đã sinh ADMIN_PASSWORD: $(env_value ADMIN_PASSWORD)"; }
[ -n "$(env_value POSTGRES_PASSWORD)" ] || { set_env POSTGRES_PASSWORD "$(rand)"; info "đã sinh POSTGRES_PASSWORD"; }
mkdir -p .env.backups && cp .env ".env.backups/.env.$(date +%Y%m%d-%H%M%S)"
tf="$(env_value BASE_TOKEN_FILE)"; [ -f "${tf:-token/base_v3_project}" ] || fail "không thấy file token: ${tf:-token/base_v3_project}"
ok ".env"

step "Build và khởi động"
if [ "$FRESH" = 1 ]; then dc up -d --build --force-recreate; else dc up -d --build; fi
for _ in $(seq 1 60); do ready >/dev/null && break; sleep 1; done
ready >/dev/null || { dc logs --tail 40 web; fail "web không lên, xem log ở trên"; }
ok "web: $(ready)"
dc ps
info "Trang quản trị : http://admin.localhost:$PORT  (mật khẩu: ADMIN_PASSWORD trong .env)"
info "Webapp project : http://<slug>.localhost:$PORT"
info "Contract API   : http://localhost:$PORT/api/v1/openapi.json  ·  kiểm tra: ./run.sh --test"
