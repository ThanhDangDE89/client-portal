// Thông báo song ngữ phía backend. Ngôn ngữ lấy từ header X-Lang (api-client gửi theo lựa chọn của người dùng),
// sau đó Accept-Language, mặc định tiếng Việt.
const M = {
  portalNotFound: { vi: 'Không tìm thấy portal', en: 'Portal not found' },
  notLoggedIn: { vi: 'Chưa đăng nhập', en: 'Not signed in' },
  portalClosed: { vi: 'Dự án đã kết thúc, portal đã đóng', en: 'The project has ended and this portal is closed' },
  managerOnly: { vi: 'Chỉ người phụ trách project được thực hiện thao tác này', en: 'Only the project manager can do this' },
  wrongPassword: { vi: 'Sai mật khẩu', en: 'Incorrect password' },
  noApi: { vi: 'Không có API này', en: 'No such API' },
  methodNotAllowed: { vi: 'Phương thức không hỗ trợ', en: 'Method not allowed' },
  badRequest: { vi: 'Request không đúng contract', en: 'Request does not match the contract' },
  badResponse: { vi: 'Response vi phạm contract', en: 'Response violates the contract' },
  bodyTooLarge: { vi: 'Body quá lớn', en: 'Request body too large' },
  badJson: { vi: 'Body không phải JSON hợp lệ', en: 'Body is not valid JSON' },
  serverError: { vi: 'Lỗi máy chủ', en: 'Server error' },
  baseReadFailed: { vi: 'Không đọc được dữ liệu từ Base', en: 'Could not read data from Base' },
  refreshFailed: { vi: 'Chưa lấy được dữ liệu mới từ Base, đang hiển thị dữ liệu gần nhất', en: 'Could not fetch new data from Base; showing the latest available data' },
  noRequestGroup: { vi: 'Project chưa có nhóm “Yêu cầu từ khách hàng”. Báo người phụ trách tạo nhóm này trên Base.', en: 'This project has no “Yêu cầu từ khách hàng” (customer requests) group. Ask the project manager to create it in Base.' },
  deadlineBeforeStart: { vi: 'Hạn chót không được trước ngày bắt đầu', en: 'The deadline cannot be before the start date' },
  invalidData: { vi: 'Dữ liệu chưa hợp lệ', en: 'Invalid data' },
  requestUpstream: { vi: 'Chưa gửi được yêu cầu sang Base, vui lòng gửi lại sau', en: 'Could not send the request to Base, please try again later' },
  pageNameMissing: { vi: 'Thiếu tên trang', en: 'Page name is required' },
  badLink: { vi: 'Link không hợp lệ', en: 'Invalid link' },
  httpsOnly: { vi: 'Chỉ nhận link https', en: 'Only https links are accepted' },
  domainNotAllowed: { vi: 'Tên miền chưa được phép nhúng', en: 'This domain is not allowed for embedding' },
  htmlEmpty: { vi: 'File html trống', en: 'The html file is empty' },
  htmlTooLarge: { vi: 'File html quá 2MB', en: 'The html file is larger than 2MB' },
  badPageType: { vi: 'Loại trang không hợp lệ', en: 'Invalid page type' },
  pageNotFound: { vi: 'Không có trang này', en: 'Page not found' },
  projectNotFound: { vi: 'Không có dự án này', en: 'Project not found' },
};

function langOf(req) {
  const x = String(req.headers['x-lang'] || '').toLowerCase();
  if (x === 'en' || x === 'vi') return x;
  return /^en\b/i.test(req.headers['accept-language'] || '') ? 'en' : 'vi';
}
const msg = (lang, key, detail) => ((M[key] && M[key][lang]) || key) + (detail ? ': ' + detail : '');

module.exports = { langOf, msg };
