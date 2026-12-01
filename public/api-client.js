// Client duy nhất để frontend lấy dữ liệu. Mỗi hàm ứng với 1 operationId trong contract/openapi.json.
// Trả về { status, data }; data là JSON đúng schema của contract, hoặc { error } khi lỗi.
// Gửi kèm X-Lang để backend trả thông báo theo ngôn ngữ người dùng chọn (UI.lang trong ui.js).
(function () {
  const qs = new URLSearchParams(location.search).get('portal'); // dùng khi trình duyệt không hỗ trợ *.localhost
  async function call(method, path, body) {
    const url = path + (qs ? (path.includes('?') ? '&' : '?') + 'portal=' + encodeURIComponent(qs) : '');
    const opt = { method, headers: { 'X-Lang': (window.UI && window.UI.lang) || 'vi' } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    try {
      const r = await fetch(url, opt);
      return { status: r.status, data: await r.json().catch(() => ({ error: 'Invalid response' })) };
    } catch (e) {
      return { status: 0, data: { error: (window.UI && window.UI.t('cannotConnect')) || 'Cannot connect to server' } };
    }
  }
  const id = (x) => encodeURIComponent(x);
  window.PortalAPI = {
    getPortalMeta: () => call('GET', '/api/v1/portal/meta'),
    portalLogin: (password) => call('POST', '/api/v1/portal/session', { password }),
    portalLogout: () => call('DELETE', '/api/v1/portal/session'),
    getPortalView: () => call('GET', '/api/v1/portal'),
    refreshPortal: () => call('POST', '/api/v1/portal/refresh'),
    getRequestOptions: () => call('GET', '/api/v1/portal/request-options'),
    createRequest: (input) => call('POST', '/api/v1/portal/requests', input),
    createPage: (input) => call('POST', '/api/v1/portal/pages', input),
    deletePage: (pageId) => call('DELETE', '/api/v1/portal/pages/' + id(pageId)),
  };
  window.AdminAPI = {
    adminLogin: (password) => call('POST', '/api/v1/admin/session', { password }),
    adminLogout: () => call('DELETE', '/api/v1/admin/session'),
    getAdminOverview: () => call('GET', '/api/v1/admin/overview'),
    getAdminDashboard: () => call('GET', '/api/v1/admin/dashboard'),
    getProjectInsights: (projectId) => call('GET', '/api/v1/admin/projects/' + id(projectId) + '/insights'),
    listPipelineRuns: (page) => call('GET', '/api/v1/admin/pipeline/runs?page=' + (page || 1)),
    requestPipelineRun: (job) => call('POST', '/api/v1/admin/pipeline/runs', { job }),
  };
})();
