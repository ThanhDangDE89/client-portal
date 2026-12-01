# Client Portal

Webapp theo dõi tiến độ triển khai cho khách hàng. Mỗi project trong service **Triển khai KH** (nhóm **Data**) trên Base Project có một webapp riêng tại `<slug>.<tên miền>`.

| Service (docker compose) | Vai trò |
|---|---|
| `postgres` | Lưu dữ liệu Base Project đã kéo về và dữ liệu của app (portal, page, phiên đăng nhập, nhật ký pipeline) |
| `pipeline` | Chạy ngầm, kéo dữ liệu service Triển khai KH từ Base Project API (`extapis.base.vn`) về Postgres, không phụ thuộc vào webapp |
| `web` | Backend API theo contract (`contract/openapi.json`) + giao diện webapp và trang quản trị. Frontend chỉ lấy dữ liệu qua API |

## Demo và hướng dẫn sử dụng

- **[docs/index.html](docs/index.html)**: hướng dẫn sử dụng từng màn hình, kèm video thao tác và ảnh chụp.
- **[docs/demo.mp4](docs/demo.mp4)**: video demo khoảng 3 phút trên app đang chạy.
- **[docs/images/](docs/images/)**: ảnh chụp từng thao tác. Mật khẩu khách và mã quản lý đã được làm mờ.

## Cài đặt lần đầu

1. Cài Docker Desktop.
2. Tạo file token Base API tại `token/base_v3_project` (một dòng, chỉ chứa token). Thư mục `token/` không được commit.
3. Chạy `./run.sh` (hoặc `.\run.ps1`). Lần đầu script tạo `.env` từ `.env.example` và sinh mật khẩu.
4. Mở http://admin.localhost:4000, đăng nhập bằng `ADMIN_PASSWORD` trong `.env`, bấm **Đồng bộ dữ liệu**.

## Bật / tắt

**Chỉ chạy bằng docker compose** qua `run.sh` (Git Bash, Linux, macOS) hoặc `run.ps1` (Windows PowerShell). Không có lệnh npm. Máy chỉ cần Docker Desktop (Compose v2), không cần cài Node hay Postgres.

| Việc | Git Bash / Linux / macOS | Windows PowerShell |
|---|---|---|
| Build và khởi động (chạy lại sau mỗi lần sửa code) | `./run.sh` | `.\run.ps1` |
| Trạng thái | `./run.sh --status` | `.\run.ps1 -Status` |
| Xem log | `./run.sh --logs pipeline` | `.\run.ps1 -Logs -Arg pipeline` |
| Đồng bộ dữ liệu (giống nút trên trang quản trị) | `./run.sh --sync catalog` hoặc `--sync details` | `.\run.ps1 -Sync -Arg details` |
| Kiểm tra contract API | `./run.sh --test` | `.\run.ps1 -Test` |
| Mở psql (vận hành, điều tra) | `./run.sh --psql` | `docker compose exec postgres psql -U portal` |
| Dừng, giữ dữ liệu | `./run.sh --stop` | `.\run.ps1 -Stop` |
| Xoá container, giữ dữ liệu | `./run.sh --down` | `.\run.ps1 -Down` |
| Tạo lại container | `./run.sh --fresh` | `.\run.ps1 -Fresh` |

Lần chạy đầu, script tự tạo `.env` và sinh `ADMIN_PASSWORD`, `POSTGRES_PASSWORD`. Mỗi lần chạy, `.env` được sao lưu vào `.env.backups/` và được bổ sung các khoá mới có trong `.env.example`.

> ⚠️ `--clean` xoá volume Postgres: mất mật khẩu portal, mã quản lý, Page và dữ liệu đã kéo. Đừng dùng nó để sửa lỗi khởi động.
>
> Đừng đổi `POSTGRES_PASSWORD` sau khi đã có dữ liệu: volume vẫn giữ mật khẩu cũ.

**Kiểm tra:**
- `./run.sh --status` phải thấy 3 container `Up`, `postgres` ở trạng thái `healthy`.
- http://localhost:4000/readyz?deep=1 phải trả `db: ok`, `baseApi: ok` và `pipelineHeartbeat` gần thời điểm hiện tại.
- `./run.sh --test` phải báo tất cả đạt.

## Contract API giữa frontend và backend

- **`contract/openapi.json`** (OpenAPI 3.1) là nguồn duy nhất định nghĩa API. Server đọc file này lúc khởi động:
  - chỉ định tuyến các operation có trong contract; đường dẫn lạ trả `404`, phương thức lạ trả `405`;
  - request body được kiểm tra theo schema; sai thì trả `400`;
  - response cũng được kiểm tra; nếu backend trả sai schema thì trả `500` và ghi log `[contract]`, để lỗi lộ ra ngay;
  - mỗi `operationId` phải có đúng 1 handler trong `server.js`, thiếu hoặc thừa thì server không khởi động.
- **Frontend chỉ lấy dữ liệu qua `public/api-client.js`** (`PortalAPI.*`, `AdminAPI.*`, mỗi hàm ứng với 1 `operationId`). Các trang HTML không gọi `fetch` hay viết đường dẫn `/api/` trực tiếp.
- **Chỉ backend truy cập Postgres:** `lib/store.js` cho web, `pipeline/` cho ELT. Script vận hành (`--sync`) cũng gọi API, xác thực bằng `Authorization: Bearer <ADMIN_PASSWORD>`.
- **Xem contract:** http://localhost:4000/api/v1/openapi.json.
- **`./run.sh --test`** chạy `tests/contract.test.js` trong container:
  - kiểm tra tĩnh: frontend không gọi API ngoài client, mọi đường dẫn có trong contract, mọi operation có hàm client;
  - gọi thật từng operation và so response với schema;
  - không tạo task trên Base.
- **Thêm hoặc đổi API theo thứ tự:**
  1. sửa `contract/openapi.json`;
  2. thêm handler trong `server.js`;
  3. thêm hàm trong `public/api-client.js`;
  4. chạy `./run.sh` rồi `./run.sh --test`.

| Operation | Endpoint | Dùng ở |
|---|---|---|
| `getPortalMeta` | `GET /api/v1/portal/meta` | Màn đăng nhập webapp |
| `portalLogin` / `portalLogout` | `POST` / `DELETE /api/v1/portal/session` | Webapp |
| `getPortalView` | `GET /api/v1/portal` | Webapp: Tổng quan, Lộ trình, Công việc, Vấn đề, Trang |
| `refreshPortal` | `POST /api/v1/portal/refresh` | Nút “Cập nhật” |
| `getRequestOptions` / `createRequest` | `GET /api/v1/portal/request-options`, `POST /api/v1/portal/requests` | + Giao việc |
| `createPage` / `deletePage` | `POST /api/v1/portal/pages`, `DELETE /api/v1/portal/pages/{id}` | + Trang, icon 🗑 cạnh tên trang (chỉ manager) |
| `adminLogin` / `adminLogout` | `POST` / `DELETE /api/v1/admin/session` | Trang quản trị |
| `getAdminOverview` | `GET /api/v1/admin/overview` | Trang quản trị: cổng đang mở, dự án đã đóng, trạng thái đồng bộ |
| `getAdminDashboard` | `GET /api/v1/admin/dashboard` | Trang quản trị: tab Tổng quan (mọi dự án) |
| `getProjectInsights` | `GET /api/v1/admin/projects/{projectId}/insights` | Trang quản trị: chi tiết 1 dự án |
| `listPipelineRuns` | `GET /api/v1/admin/pipeline/runs?page=N` | Trang quản trị: lịch sử đồng bộ, 10 dòng/trang |
| `requestPipelineRun` | `POST /api/v1/admin/pipeline/runs` | Nút Đồng bộ dữ liệu, `run.sh --sync` |
| `health` | `GET /readyz` | Vận hành |

## Pipeline (ELT Base Project → Postgres, chỉ service Triển khai KH)

| Job | Khi nào chạy | Làm gì | Chi phí API |
|---|---|---|---|
| `catalog` | Nút **Đồng bộ dữ liệu** (trang quản trị), `run.sh --sync catalog` | Tìm service đích, rồi `project/list` của riêng service đó. Project vừa **đóng** được ghi `is_closed` và `closed_at` ngay. Project mới được **tạo slug**. Project mới hoặc vừa đóng được kéo chi tiết luôn. Dữ liệu ngoài service đích bị dọn khỏi database | 2 lần + chi tiết project mới |
| `details` | Ngay sau `catalog` khi bấm **Đồng bộ dữ liệu**, `run.sh --sync details` | Nhóm, board, task và issue của tất cả project đang mở trong service | ~3–4 lần / project |
| `project` | Khi khách bấm “Cập nhật” hoặc giao việc | Làm mới 1 project, tối đa 1 lần / `REFRESH_COOLDOWN_SEC` | ~4 lần |

- Đổi service đích bằng `BASE_SERVICE_GROUP` và `BASE_SERVICE_NAME` trong `.env`.
- **Snapshot theo ngày:** mỗi lần kéo chi tiết một project, pipeline ghi (hoặc ghi đè) số liệu của ngày hôm nay vào `project_snapshots`. Vì không chạy theo lịch, chỉ những ngày có đồng bộ mới có snapshot. Số liệu chỉ tính task cấp cao nhất, gồm: tổng, xong, xong muộn, quá hạn, đang làm, chưa bắt đầu, thiếu kế hoạch, yêu cầu của khách, %. Dùng cho xu hướng và so sánh với tuần trước.
- **Thời điểm tiếp nhận yêu cầu của khách:** với task trong nhóm “Yêu cầu từ khách hàng” đã rời trạng thái nháp, pipeline đọc `task/get.activity` **một lần** và ghi `tasks.accepted_at`.
- Project có trạng thái Hoàn thành (10) hoặc Lưu trữ (-1) được tính là **closed**: chuyển sang tab “Dự án đã đóng” ở trang quản trị và portal của khách bị đóng. Project mở lại thì tự trở về mục đang mở.
- Bản ghi không còn trả về từ API được đánh dấu `is_deleted`, không xoá cứng.
- Cột `raw` giữ nguyên bản ghi API để sau này dựng thêm báo cáo không phải kéo lại.
- Bộ giới hạn tốc độ: tối đa `BASE_API_RATE_PER_MIN` lần gọi/phút cho mỗi tiến trình. Gặp `429` thì chờ theo `Retry-After`. Base cho 200 lần/10 phút mỗi token và 1000 lần/giờ mỗi workspace.
- Mọi lần chạy được ghi vào bảng `sync_runs` và hiện ở tab **Đồng bộ dữ liệu** của trang quản trị.
- **Thời gian chạy ước tính:** `details` tốn khoảng 4 lần gọi cho mỗi project đang mở. Với 15 lần/phút thì 1000 project mất khoảng 4–5 giờ cho một lần bấm đồng bộ.

## Bảng dữ liệu

```
services        service đích (Triển khai KH)
projects        project của service; is_closed, closed_at, is_deleted, details_synced_at
project_groups  nhóm công việc của project
boards          board Tasks / Issues
tasks           task và issue (cột kind), có code, trạng thái, ngày, người phụ trách, raw
portals         slug ↔ project, mật khẩu khách, mã quản lý
pages           Page tuỳ chỉnh của từng portal (link nhúng / html)
sessions        phiên đăng nhập
project_snapshots  số liệu tiến độ mỗi ngày của từng project
sync_runs       nhật ký pipeline;  sync_requests  yêu cầu chạy từ API
app_state       nhịp tim (heartbeat) của pipeline
```

Migration nằm trong `migrations/*.sql` và tự chạy khi `web` hoặc `pipeline` khởi động. Thêm thay đổi schema bằng file mới, không sửa file đã chạy.

## Dashboard báo cáo (trang quản trị, tab Tổng quan)

Chỉ có ở **trang quản trị**, không hiện cho khách. Tab Tổng quan gồm:

- **Bộ lọc:** tìm theo tên hoặc slug; lọc theo kế hoạch (Nhanh hơn / Đúng / Chậm / Chưa đủ dữ liệu); chỉ dự án có việc quá hạn, dự báo trễ hạn, có yêu cầu chờ; sắp xếp (rủi ro cao trước, tiến độ, quá hạn, dự báo xong, tên). Khi lọc, chỉ số và biểu đồ tính lại theo các dự án đang hiện (trừ xu hướng).
- **Khối tiến độ chung** và **số dự án theo từng nhãn kế hoạch**.
- **Chỉ số gộp mọi dự án đang mở:** tiến độ chung, số dự án chậm kế hoạch, số dự án có nguy cơ trễ hạn, quá hạn, đến hạn 7 ngày, tỷ lệ đúng hạn, yêu cầu chờ tiếp nhận, % thiếu kế hoạch.
- **Biểu đồ:** phân bố dự án theo kế hoạch, tiến độ từng dự án (có vạch kế hoạch), xu hướng % hoàn thành (từ snapshot); nhãn so với tuần trước.
- **Bảng chỉ số từng dự án.** Bấm vào một dòng để xem insight chi tiết của dự án đó.

Insight tính ở backend (`lib/insights.js`), trả qua `getAdminDashboard` / `getProjectInsights`. Chỉ tính task cấp cao nhất, không tính task lưu trữ.

| Insight | Cách tính |
|---|---|
| Tiến độ so với kế hoạch | % task xong so với % thời gian đã qua (từ ngày bắt đầu sớm nhất tới deadline muộn nhất); lệch quá 10 điểm thì gắn nhãn Nhanh / Chậm |
| Tỷ lệ đúng hạn | Task xong đúng hạn chia cho task đã xong có deadline; số ngày trễ trung bình; các task trễ nhiều nhất |
| Quá hạn | Số task quá hạn, số ngày trễ trung bình, 5 task trễ lâu nhất |
| Rủi ro 7 ngày tới | Task đến hạn trong 7 ngày, trong đó số task chưa bắt đầu |
| Tốc độ hoàn thành | Số task xong mỗi tuần (6 tuần, bắt đầu thứ Hai), trung bình 4 tuần đã hết, xu hướng |
| Dự báo hoàn thành | Số task còn lại chia cho tốc độ; so với deadline muộn nhất. Chưa đủ 4 tuần thì tính tốc độ trên tối thiểu 7 ngày |
| Điểm nghẽn theo nhóm | % xong so với kế hoạch của từng nhóm, số task quá hạn; nhóm cần chú ý |
| Tải theo người phụ trách | Task đang mở, quá hạn, đã xong của từng người |
| Yêu cầu từ khách hàng | Số yêu cầu đã gửi, chờ tiếp nhận, đang xử lý, đã xong; thời gian tiếp nhận và xử lý trung bình; yêu cầu chờ lâu nhất |
| Chất lượng kế hoạch | % task thiếu deadline hoặc chưa xếp nhóm (số liệu khác bị lệch nếu tỷ lệ này cao) |
| Xu hướng, so với tuần trước | Từ `project_snapshots`: đường % hoàn thành theo ngày; thay đổi % xong, số task xong, số quá hạn so với 7 ngày trước |

## Giao diện: sáng / tối và VI / EN

- Nút trên header của cả 2 trang, có cả ở màn đăng nhập:
  - giao diện: ◐ Theo hệ thống · ☀ Sáng · ☾ Tối;
  - ngôn ngữ: VI · EN.
- Lựa chọn được lưu trong trình duyệt của từng người dùng.
- Toàn bộ chữ nằm trong từ điển ở `public/ui.js` (`DICT.vi`, `DICT.en`). Thuật ngữ thống nhất: bản VI hoàn toàn tiếng Việt (Công việc, Vấn đề, Trang, Hạn chót…), bản EN hoàn toàn tiếng Anh.
- API trả **mã trạng thái** (`overdue`, `in_progress`, `pending`, `not_started`, `done`, `done_late`, `failed`, `archived`; nhãn kế hoạch `ahead`, `on_track`, `behind`, `no_data`), frontend dịch theo ngôn ngữ.
- Thông báo lỗi do backend trả theo header `X-Lang` mà `api-client.js` gửi kèm (`lib/i18n.js`).
- Dữ liệu lấy từ Base (tên dự án, tên công việc, tên nhóm…) giữ nguyên, không dịch.

## Webapp

- **Trang quản trị** http://admin.localhost:4000:
  - Nút **Đồng bộ dữ liệu** trên header: quét dự án (tạo slug cho dự án mới, chuyển dự án đã đóng) rồi kéo công việc của mọi dự án đang mở. Khoá lại trong lúc đang chạy.
  - *Tổng quan*: dashboard báo cáo có bộ lọc.
  - *Cổng đang mở*: tên miền con, link, mật khẩu khách, mã quản lý.
  - *Dự án đã đóng*.
  - *Đồng bộ dữ liệu*: trạng thái pipeline, lịch sử chạy phân trang 10 dòng.

  Trang này không tạo được slug: slug chỉ sinh ra từ dữ liệu Base khi đồng bộ.
- **Webapp của project** http://&lt;slug&gt;.localhost:4000, menu gồm:
  - **Lộ trình triển khai**: Tổng quan, Lộ trình (Gantt theo nhóm, lọc theo khoảng ngày, xem theo Tuần / Tháng), Công việc, Vấn đề, + Giao việc.
  - Các **Trang** tuỳ chỉnh (link nhúng hoặc file HTML).
  - **+ Trang** và icon **🗑** cạnh tên trang để xoá: chỉ hiện khi đăng nhập bằng mã quản lý (người phụ trách dự án).
  - Nút **Cập nhật**: làm mới riêng dự án này từ Base (tối đa 1 lần / `REFRESH_COOLDOWN_SEC`).
- Trình duyệt không mở được `*.localhost` thì dùng `http://localhost:4000/?portal=<slug>`.

## Cấu trúc

```
docker-compose.yml, Dockerfile   postgres + web + pipeline (cách chạy duy nhất)
run.sh / run.ps1                 bật, tắt, log, đồng bộ, test contract, psql
.env.example                     cấu hình mẫu
contract/openapi.json            contract API frontend ↔ backend
server.js                        backend: định tuyến theo contract, handler, /readyz
lib/contract.js                  đọc contract, kiểm tra request/response
lib/store.js                     đọc/ghi Postgres cho web
lib/base-api.js                  gọi Base API + giới hạn tốc độ, tạo yêu cầu
lib/db.js, lib/config.js         kết nối DB + migration, đọc .env
lib/insights.js                  tính insight cho dashboard
lib/i18n.js                      thông báo lỗi VI / EN theo X-Lang
pipeline/worker.js, sync.js      pipeline ELT chạy ngầm
migrations/                      schema Postgres
public/api-client.js             client API duy nhất của frontend
public/portal.html, admin.html   giao diện
public/ui.js, style.css          từ điển VI / EN, định dạng, biểu đồ, giao diện sáng / tối
docs/                            hướng dẫn sử dụng (index.html), video demo, ảnh chụp
tests/contract.test.js           kiểm tra contract
token/                           token Base API (không commit, mount read-only vào container)
```

## Lưu ý vận hành

- **Không chạy theo lịch:** project mới hoặc đã đóng chỉ được cập nhật khi admin bấm **Đồng bộ dữ liệu**. Lần khởi động đầu với database trống, pipeline tự kéo 1 lần.
- Không commit `.env`, `.env.backups/` và `token/` (đã có trong `.gitignore`).

## Giới hạn hiện tại của Base API

- Chưa có API đọc Lộ trình (roadmap): tab Lộ trình dựng theo nhóm task.
- Chưa tạo được nhóm công việc qua API: nhóm “Yêu cầu từ khách hàng” phải tạo tay trên Base.
- `task/create` chỉ nhận board Tasks: yêu cầu loại Issue được tạo thành task có tiền tố `[Issue]`.
- Chưa có API tra tên người dùng: người phụ trách hiện dạng `user #id`.
