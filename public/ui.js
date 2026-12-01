// Dùng chung cho admin.html và portal.html: giao diện sáng/tối, ngôn ngữ VI/EN, định dạng, nhãn trạng thái, biểu đồ, dashboard insight.
// Lựa chọn của người dùng lưu trong localStorage (chỉ là tiện ích cho từng trình duyệt, không có cũng chạy được).
(function () {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

  // ---------- Từ điển ----------
  // Thuật ngữ thống nhất: VI dùng tiếng Việt hoàn toàn; EN dùng tiếng Anh hoàn toàn.
  const DICT = {
    vi: {
      // chung
      lang: 'Ngôn ngữ', theme: 'Giao diện', themeAuto: 'Theo hệ thống', themeLight: 'Sáng', themeDark: 'Tối',
      signIn: 'Đăng nhập', signOut: 'Đăng xuất', password: 'Mật khẩu', refresh: 'Cập nhật', refreshing: 'Đang cập nhật…', loading: 'Đang tải…',
      cannotConnect: 'Không kết nối được máy chủ', none: 'Chưa có', yes: 'Có', no: 'Không', all: 'Tất cả', prev: 'Trước', next: 'Sau', page: 'Trang',
      unassigned: 'Chưa giao', noGroup: 'Chưa xếp nhóm', noDate: 'Chưa có ngày', today: 'Hôm nay', month: 'Tháng', week: 'Tuần', days: 'ngày', hours: 'giờ', minutes: 'phút',
      tasks_n: 'công việc', code: 'Mã', task: 'Công việc', group: 'Nhóm', start: 'Bắt đầu', deadline: 'Hạn chót', finishedOn: 'Ngày xong', assignee: 'Người phụ trách', status: 'Trạng thái',
      // trạng thái
      st_overdue: 'Quá hạn', st_in_progress: 'Đang làm', st_pending: 'Chờ tiếp nhận', st_not_started: 'Chưa bắt đầu', st_done: 'Hoàn thành', st_done_late: 'Hoàn thành muộn', st_failed: 'Thất bại', st_archived: 'Lưu trữ',
      sch_ahead: 'Nhanh hơn kế hoạch', sch_on_track: 'Đúng kế hoạch', sch_behind: 'Chậm so với kế hoạch', sch_no_data: 'Chưa đủ dữ liệu',
      // portal
      portalNotFound: 'Không tìm thấy cổng khách hàng', checkLink: 'Kiểm tra lại đường dẫn đã được gửi.', portalClosedMsg: 'Dự án đã kết thúc. Cổng khách hàng đã đóng.',
      portalSubtitle: 'Lộ trình triển khai Base', enterPortal: 'Vào cổng', sessionExpired: 'Phiên đăng nhập đã hết, vui lòng nhập lại mật khẩu',
      dataAt: 'Dữ liệu lúc', noDataYet: 'Chưa có dữ liệu, đang chờ đồng bộ', manager: 'Người phụ trách dự án',
      refreshSkipped: 'Dữ liệu vừa được cập nhật, có thể làm mới lại sau {n} giây.', refreshFailedShort: 'Chưa cập nhật được',
      navRoadmap: 'Lộ trình triển khai', navAddPage: '+ Trang', tabOverview: 'Tổng quan', tabTimeline: 'Lộ trình', tabTasks: 'Công việc', tabIssues: 'Vấn đề', tabRequest: '+ Giao việc',
      progress: 'Tiến độ', doneOf: '{a}/{b} công việc hoàn thành', overdueTasks: 'công việc chưa xong đã quá hạn chót', inProgress: 'Đang làm', pendingRequests: '{n} yêu cầu chờ tiếp nhận',
      doneLate: 'Hoàn thành muộn', afterDeadline: 'xong sau hạn chót', period: 'Thời gian', periodHint: 'từ ngày bắt đầu sớm nhất tới hạn chót muộn nhất',
      byStatus: 'Phân bổ theo trạng thái', byGroup: 'Tiến độ theo nhóm công việc', overdue: 'Quá hạn', dueIn7: 'Đến hạn trong 7 ngày', noOverdue: 'Không có công việc quá hạn', noDue: 'Không có công việc sắp đến hạn',
      noRequestGroup: 'Dự án chưa có nhóm “Yêu cầu từ khách hàng” nên chưa giao việc được. Báo người phụ trách tạo nhóm này trên Base.',
      noTimeline: 'Chưa có công việc nào để dựng lộ trình', groupsN: 'nhóm công việc', completed: 'hoàn thành', from: 'Từ ngày', to: 'Đến ngày', reset: 'Mặc định',
      timelineHint: 'Mặc định: ngày bắt đầu sớm nhất → hạn chót muộn nhất', groupAndTask: 'Nhóm & công việc', done: 'Hoàn thành', noneInRange: 'Không có công việc nào trong khoảng thời gian này',
      other: 'Khác', requester: 'Người yêu cầu', lateNote: 'Hoàn thành sau hạn chót được đánh dấu', noTasks: 'Chưa có công việc',
      iss_overdue: 'Quá hạn', iss_open: 'Chưa xử lý', iss_doing: 'Đang xử lý', iss_resolved: 'Đã giải quyết',
      embedBlocked: 'Nếu nội dung không hiện, trang gốc đang chặn nhúng.', openNewTab: 'Mở tab mới',
      addPage: 'Thêm trang', pageName: 'Tên trang', pageNamePh: 'VD: Báo cáo tuần', type: 'Loại', embedLink: 'Link nhúng', importHtml: 'Nhập file html', httpsLink: 'Link https', htmlFile: 'File html',
      pageHint: 'Trang chỉ hiện trong cổng của khách hàng này. Link phải thuộc tên miền được phép nhúng.', pickFile: 'Chưa chọn file', existingPages: 'Trang hiện có', delete: 'Xoá', confirmDeletePage: 'Xoá trang này?',
      requestTitle: 'Giao việc cho đội triển khai', requiredHint: 'Trường có * là bắt buộc, các trường khác có thể bỏ qua.', kindTask: 'Công việc', kindIssue: 'Vấn đề',
      workGroup: 'Nhóm công việc', reqName: 'Tên yêu cầu', yourName: 'Tên của bạn', description: 'Mô tả', descPh: 'Chi tiết yêu cầu', startDate: 'Ngày bắt đầu',
      priority: 'Mức ưu tiên', notChosen: '— Không chọn —', pr_none: 'Không ưu tiên', pr_low: 'Thấp', pr_med: 'Trung bình', pr_high: 'Cao', pr_urgent: 'Khẩn cấp',
      parentTask: 'Công việc cha', noParent: '— Không có —', doer: 'Người thực hiện', dri: 'Người chịu trách nhiệm', stage: 'Giai đoạn', projectCreator: 'người tạo dự án',
      requestHint: 'Mặc định giao cho người tạo dự án. Đã gửi thì không sửa được.', send: 'Gửi yêu cầu', sending: 'Đang gửi…', cannotRequest: 'Chưa giao việc được',
      formLoadFailed: 'Không tải được dữ liệu biểu mẫu', sentRequests: 'Yêu cầu đã gửi', dueOn: 'hạn', refreshHint: 'Bấm “Cập nhật” để xem trạng thái mới nhất từ Base.',
      alreadySent: 'Yêu cầu này đã gửi trước đó', sent: 'Đã gửi', sendFailed: 'Không gửi được, vui lòng thử lại',
      // admin
      adminTitle: 'Quản trị cổng khách hàng', adminSubtitle: 'Mỗi dự án trên Base tự động có một cổng khách hàng', adminPwHint: 'Mật khẩu: ADMIN_PASSWORD trong file .env', adminPwPh: 'Mật khẩu quản trị',
      tabDashboard: 'Tổng quan', tabActive: 'Cổng đang mở', tabClosed: 'Dự án đã đóng', tabPipeline: 'Đồng bộ dữ liệu',
      plReady: 'Đồng bộ: sẵn sàng', plRunning: 'Đồng bộ: đang chạy', plDown: 'Đồng bộ: không phản hồi', service: 'Dịch vụ', serviceGroup: 'nhóm',
      openProjects: 'Dự án đang mở', closedProjects: 'Dự án đã đóng', tasksIssues: 'Công việc · Vấn đề',
      subdomain: 'Tên miền con', baseProject: 'Dự án trên Base', customerPw: 'Mật khẩu khách', managerKey: 'Mã quản lý', pagesCol: 'Trang', dataAtCol: 'Dữ liệu lúc', closedAt: 'Đóng lúc',
      notOnBase: 'Không còn trên Base', missingReqGroup: 'Thiếu nhóm “Yêu cầu từ khách hàng”', st10: 'Hoàn thành', stArchived: 'Lưu trữ', overdueN: '{n} quá hạn', doneShort: 'xong',
      noActive: 'Chưa có cổng nào. Quá trình đồng bộ sẽ tự tạo khi có dự án trong dịch vụ đích.', noClosed: 'Chưa có dự án nào đã đóng.',
      activeHint: 'Mật khẩu khách: gửi cho khách hàng. Mã quản lý: dành cho người phụ trách dự án, đăng nhập bằng mã này để thêm trang.',
      closedHint: 'Dự án chuyển sang Hoàn thành hoặc Lưu trữ trên Base sẽ tự vào mục này ở lần quét kế tiếp, cổng của khách bị đóng.',
      schedule: 'Cách chạy', syncNow: 'Đồng bộ dữ liệu', syncBusy: 'Đang đồng bộ…', manualOnly: 'Không chạy theo lịch. Bấm “Đồng bộ dữ liệu” để quét dự án (dự án mới, dự án đã đóng) rồi kéo công việc của mọi dự án đang mở.', jobCatalog: 'Quét dự án', jobDetails: 'Kéo công việc', jobProject: 'Làm mới 1 dự án',
      catalogEvery: 'Quét dự án trong dịch vụ: mỗi {n} phút. Phát hiện dự án mới (tạo tên miền con) và dự án đã đóng.',
      detailsDaily: 'Kéo công việc và vấn đề của mọi dự án đang mở: hằng ngày, lần tới {t}.', apiRate: 'Giới hạn gọi API: {n} lần/phút.', heartbeat: 'Nhịp tim lúc {t} · hàng đợi {n}',
      runCatalog: 'Quét dự án ngay', runDetails: 'Kéo công việc ngay', runQueued: 'Đã gửi yêu cầu, tiến trình đồng bộ sẽ nhận trong vòng 15 giây', runHistory: 'Lịch sử chạy',
      apiCalls: '{n} lần gọi API', newSlugs: 'tên miền con mới', justClosed: 'vừa đóng', runOk: 'Xong', runFailed: 'Lỗi', runRunning: 'Đang chạy', noRuns: 'Chưa chạy',
      pageOf: 'Trang {p}/{n} · {t} lần chạy', trigger_schedule: 'theo lịch', trigger_manual: 'thủ công', trigger_startup: 'khởi động', trigger_refresh: 'khách bấm cập nhật', trigger_request: 'sau khi giao việc', trigger_test: 'kiểm tra',
      // dashboard
      dashTitle: 'Tổng quan mọi dự án đang mở', searchProject: 'Tìm dự án theo tên hoặc slug…', all: 'Tất cả', f_overdue: 'Có việc quá hạn', f_risk: 'Dự báo trễ hạn', f_req: 'Có yêu cầu chờ', sortBy: 'Sắp xếp', sort_risk: 'Rủi ro cao trước', sort_pctAsc: 'Tiến độ thấp → cao', sort_pctDesc: 'Tiến độ cao → thấp', sort_overdue: 'Quá hạn nhiều nhất', sort_forecast: 'Dự báo xong sớm nhất', sort_name: 'Tên A → Z', resetFilter: 'Bỏ lọc', reload: 'Tải lại', shownOf: '{n}/{m} dự án', avgProgressFiltered: 'Tiến độ trung bình (đang lọc)', schedMix: 'Phân bố theo kế hoạch', projectsShort: 'dự án', progressByProject: 'Tiến độ từng dự án', topN: 'hiển thị {n} dự án đầu', trendAllNote: 'Xu hướng tính trên mọi dự án, không theo bộ lọc.', noMatch: 'Không có dự án nào khớp bộ lọc.', avgProgress: 'Tiến độ chung', behindProjects: 'Dự án chậm kế hoạch', atRiskProjects: 'Dự án có nguy cơ trễ hạn',
      onTimeRate: 'Tỷ lệ đúng hạn', dueSoon: 'Đến hạn 7 ngày tới', pendingReq: 'Yêu cầu chờ tiếp nhận', unplanned: 'Thiếu kế hoạch', projectsN: '{n} dự án',
      vsLastWeek: 'So với tuần trước', pctPoints: 'điểm %', moreDone: 'thêm {n} công việc xong', overdueChange: 'quá hạn',
      trendPct: 'Xu hướng % hoàn thành', fromSnapshot: '(ảnh chụp số liệu hằng ngày)', needSnapshots: 'Cần ít nhất 2 ngày ảnh chụp số liệu để vẽ xu hướng. Hệ thống ghi mỗi ngày',
      haveDays: 'đã có {n} ngày', byProject: 'Chỉ số từng dự án', project: 'Dự án', plan: 'Kế hoạch', forecast: 'Dự báo xong', viewDetail: 'Xem chi tiết', back: '← Quay lại tổng quan',
      planVsActual: 'Tiến độ so với kế hoạch', planPct: 'kế hoạch {n}%', points: 'điểm', onTimeOf: '{a}/{b} công việc xong đúng hạn', avgLate: 'trễ TB {n} ngày',
      avgOverdue: 'trễ trung bình {n} ngày', noOverdueShort: 'không có công việc quá hạn', risk7: 'Rủi ro 7 ngày tới', dueNotStarted: 'đến hạn · {n} chưa bắt đầu',
      forecastDone: 'Dự báo hoàn thành', finished: 'Đã xong', remaining: '{n} còn lại · {v}/tuần', meets: 'Kịp hạn chót {d}', misses: 'Trễ {n} ngày so với hạn chót {d}',
      velocity: 'Tốc độ hoàn thành', perWeekAvg: 'việc/tuần · TB 4 tuần: {n}', weekOf: 'Tuần từ {d}', thisWeek: '(tuần này, chưa hết)', doneInWeek: '{n} công việc hoàn thành',
      bottleneck: 'Điểm nghẽn theo nhóm công việc', watchGroup: 'Nhóm cần chú ý', planLine: 'Vạch đứng: tiến độ kế hoạch theo ngày bắt đầu và hạn chót của nhóm.',
      workload: 'Tải theo người phụ trách', openCol: 'Đang mở', doneCol: 'Đã xong', lateDays: 'trễ {n} ngày', leftDays: 'còn {n} ngày', waitDays: 'chờ {n} ngày',
      customerRequests: 'Yêu cầu từ khách hàng', reqSent: 'đã gửi', reqPending: 'chờ tiếp nhận', reqDoing: 'đang xử lý', reqDone: 'đã xong',
      avgAccept: 'Thời gian tiếp nhận trung bình', avgResolve: 'xử lý xong trung bình', waitingLongest: 'Chờ lâu nhất', mostLate: 'Hoàn thành muộn nhiều nhất',
      planQuality: 'Chất lượng kế hoạch', unplannedPct: '{n}% công việc thiếu kế hoạch', planOk: 'Đủ kế hoạch', noDeadlineN: '{n} công việc chưa có hạn chót', noGroupN: '{n} công việc chưa xếp nhóm',
      planWarn: 'Các công việc này không được tính vào lộ trình, dự báo và tỷ lệ đúng hạn nên số liệu có thể lệch.', noDeadline: 'chưa có hạn chót',
      snapPoint: '{d}: {p}% hoàn thành ({a}/{b}), {o} quá hạn', calculating: 'Đang tính số liệu…', loadFailed: 'Không tải được số liệu', noProjects: 'Chưa có dự án đang mở',
    },
    en: {
      lang: 'Language', theme: 'Theme', themeAuto: 'System', themeLight: 'Light', themeDark: 'Dark',
      signIn: 'Sign in', signOut: 'Sign out', password: 'Password', refresh: 'Refresh', refreshing: 'Refreshing…', loading: 'Loading…',
      cannotConnect: 'Cannot connect to server', none: 'None', yes: 'Yes', no: 'No', all: 'All', prev: 'Previous', next: 'Next', page: 'Page',
      unassigned: 'Unassigned', noGroup: 'No group', noDate: 'No date', today: 'Today', month: 'Month', week: 'Week', days: 'days', hours: 'hours', minutes: 'minutes',
      tasks_n: 'tasks', code: 'Code', task: 'Task', group: 'Group', start: 'Start', deadline: 'Deadline', finishedOn: 'Finished', assignee: 'Assignee', status: 'Status',
      st_overdue: 'Overdue', st_in_progress: 'In progress', st_pending: 'Awaiting acceptance', st_not_started: 'Not started', st_done: 'Done', st_done_late: 'Done late', st_failed: 'Failed', st_archived: 'Archived',
      sch_ahead: 'Ahead of plan', sch_on_track: 'On track', sch_behind: 'Behind plan', sch_no_data: 'Not enough data',
      portalNotFound: 'Customer portal not found', checkLink: 'Please check the link you were sent.', portalClosedMsg: 'The project has ended. This customer portal is closed.',
      portalSubtitle: 'Base implementation roadmap', enterPortal: 'Enter portal', sessionExpired: 'Your session has expired, please enter the password again',
      dataAt: 'Data as of', noDataYet: 'No data yet, waiting for sync', manager: 'Project manager',
      refreshSkipped: 'Data was just refreshed; you can refresh again in {n} seconds.', refreshFailedShort: 'Could not refresh',
      navRoadmap: 'Implementation roadmap', navAddPage: '+ Page', tabOverview: 'Overview', tabTimeline: 'Timeline', tabTasks: 'Tasks', tabIssues: 'Issues', tabRequest: '+ New request',
      progress: 'Progress', doneOf: '{a}/{b} tasks done', overdueTasks: 'unfinished tasks past their deadline', inProgress: 'In progress', pendingRequests: '{n} requests awaiting acceptance',
      doneLate: 'Done late', afterDeadline: 'finished after the deadline', period: 'Period', periodHint: 'from the earliest start to the latest deadline',
      byStatus: 'Tasks by status', byGroup: 'Progress by work group', overdue: 'Overdue', dueIn7: 'Due in the next 7 days', noOverdue: 'No overdue tasks', noDue: 'No tasks due soon',
      noRequestGroup: 'This project has no “Yêu cầu từ khách hàng” (customer requests) group, so requests cannot be sent yet. Ask the project manager to create it in Base.',
      noTimeline: 'No tasks to build a timeline yet', groupsN: 'work groups', completed: 'complete', from: 'From', to: 'To', reset: 'Default',
      timelineHint: 'Default: earliest start → latest deadline', groupAndTask: 'Groups & tasks', done: 'Done', noneInRange: 'No tasks in this period',
      other: 'Other', requester: 'Requested by', lateNote: 'Tasks finished after the deadline are marked', noTasks: 'No tasks yet',
      iss_overdue: 'Overdue', iss_open: 'Open', iss_doing: 'In progress', iss_resolved: 'Resolved',
      embedBlocked: 'If nothing shows, the source site blocks embedding.', openNewTab: 'Open in new tab',
      addPage: 'Add page', pageName: 'Page name', pageNamePh: 'e.g. Weekly report', type: 'Type', embedLink: 'Embed link', importHtml: 'Import html file', httpsLink: 'https link', htmlFile: 'Html file',
      pageHint: 'The page only appears in this customer’s portal. Links must be on an allowed domain.', pickFile: 'No file selected', existingPages: 'Existing pages', delete: 'Delete', confirmDeletePage: 'Delete this page?',
      requestTitle: 'Send a request to the implementation team', requiredHint: 'Fields marked * are required; the rest are optional.', kindTask: 'Task', kindIssue: 'Issue',
      workGroup: 'Work group', reqName: 'Request title', yourName: 'Your name', description: 'Description', descPh: 'Request details', startDate: 'Start date',
      priority: 'Priority', notChosen: '— Not set —', pr_none: 'No priority', pr_low: 'Low', pr_med: 'Medium', pr_high: 'High', pr_urgent: 'Urgent',
      parentTask: 'Parent task', noParent: '— None —', doer: 'Assignee', dri: 'Responsible (DRI)', stage: 'Stage', projectCreator: 'project creator',
      requestHint: 'Assigned to the project creator by default. Requests cannot be edited once sent.', send: 'Send request', sending: 'Sending…', cannotRequest: 'Requests unavailable',
      formLoadFailed: 'Could not load the form', sentRequests: 'Sent requests', dueOn: 'due', refreshHint: 'Click “Refresh” to see the latest status from Base.',
      alreadySent: 'This request was already sent', sent: 'Sent', sendFailed: 'Could not send, please try again',
      adminTitle: 'Customer portal admin', adminSubtitle: 'Every Base project automatically gets a customer portal', adminPwHint: 'Password: ADMIN_PASSWORD in the .env file', adminPwPh: 'Admin password',
      tabDashboard: 'Dashboard', tabActive: 'Active portals', tabClosed: 'Closed projects', tabPipeline: 'Data sync',
      plReady: 'Sync: ready', plRunning: 'Sync: running', plDown: 'Sync: not responding', service: 'Service', serviceGroup: 'group',
      openProjects: 'Open projects', closedProjects: 'Closed projects', tasksIssues: 'Tasks · Issues',
      subdomain: 'Subdomain', baseProject: 'Project on Base', customerPw: 'Customer password', managerKey: 'Manager key', pagesCol: 'Pages', dataAtCol: 'Data as of', closedAt: 'Closed at',
      notOnBase: 'No longer on Base', missingReqGroup: 'Missing “Yêu cầu từ khách hàng” group', st10: 'Completed', stArchived: 'Archived', overdueN: '{n} overdue', doneShort: 'done',
      noActive: 'No portals yet. Sync creates them automatically when the target service has projects.', noClosed: 'No closed projects yet.',
      activeHint: 'Customer password: send to the customer. Manager key: for the project manager; signing in with it allows adding pages.',
      closedHint: 'Projects marked Completed or Archived on Base move here at the next scan, and their customer portal is closed.',
      schedule: 'How it runs', syncNow: 'Sync data', syncBusy: 'Syncing…', manualOnly: 'No schedule. Click “Sync data” to scan projects (new and closed) and then pull tasks for every open project.', jobCatalog: 'Project scan', jobDetails: 'Task pull', jobProject: 'Single project refresh',
      catalogEvery: 'Scan projects in the service every {n} minutes. Detects new projects (creates subdomains) and closed projects.',
      detailsDaily: 'Pull tasks and issues for all open projects daily; next run {t}.', apiRate: 'API call limit: {n} per minute.', heartbeat: 'Heartbeat {t} · queue {n}',
      runCatalog: 'Scan projects now', runDetails: 'Pull tasks now', runQueued: 'Request sent; the sync worker will pick it up within 15 seconds', runHistory: 'Run history',
      apiCalls: '{n} API calls', newSlugs: 'new subdomains', justClosed: 'just closed', runOk: 'Done', runFailed: 'Failed', runRunning: 'Running', noRuns: 'No runs yet',
      pageOf: 'Page {p}/{n} · {t} runs', trigger_schedule: 'scheduled', trigger_manual: 'manual', trigger_startup: 'startup', trigger_refresh: 'customer refresh', trigger_request: 'after request', trigger_test: 'test',
      dashTitle: 'All open projects', searchProject: 'Search project by name or slug…', all: 'All', f_overdue: 'Has overdue', f_risk: 'Forecast late', f_req: 'Has pending requests', sortBy: 'Sort', sort_risk: 'Highest risk first', sort_pctAsc: 'Progress low → high', sort_pctDesc: 'Progress high → low', sort_overdue: 'Most overdue', sort_forecast: 'Earliest forecast', sort_name: 'Name A → Z', resetFilter: 'Clear filters', reload: 'Reload', shownOf: '{n}/{m} projects', avgProgressFiltered: 'Average progress (filtered)', schedMix: 'Schedule mix', projectsShort: 'projects', progressByProject: 'Progress by project', topN: 'showing first {n}', trendAllNote: 'Trend covers all projects, not the filter.', noMatch: 'No projects match the filters.', avgProgress: 'Overall progress', behindProjects: 'Projects behind plan', atRiskProjects: 'Projects at risk of missing deadline',
      onTimeRate: 'On-time rate', dueSoon: 'Due in next 7 days', pendingReq: 'Requests awaiting acceptance', unplanned: 'Missing plan', projectsN: '{n} projects',
      vsLastWeek: 'Compared with last week', pctPoints: 'percentage points', moreDone: '{n} more tasks done', overdueChange: 'overdue',
      trendPct: '% complete trend', fromSnapshot: '(daily snapshots)', needSnapshots: 'At least 2 days of snapshots are needed to draw a trend. A snapshot is recorded every day',
      haveDays: '{n} so far', byProject: 'Metrics by project', project: 'Project', plan: 'Plan', forecast: 'Forecast finish', viewDetail: 'View details', back: '← Back to dashboard',
      planVsActual: 'Progress vs plan', planPct: 'plan {n}%', points: 'pts', onTimeOf: '{a}/{b} tasks done on time', avgLate: 'avg {n} days late',
      avgOverdue: 'avg {n} days overdue', noOverdueShort: 'no overdue tasks', risk7: 'Risk in next 7 days', dueNotStarted: 'due · {n} not started',
      forecastDone: 'Forecast completion', finished: 'Finished', remaining: '{n} left · {v}/week', meets: 'Meets deadline {d}', misses: '{n} days after deadline {d}',
      velocity: 'Completion rate', perWeekAvg: 'tasks/week · 4-week avg: {n}', weekOf: 'Week of {d}', thisWeek: '(this week, in progress)', doneInWeek: '{n} tasks done',
      bottleneck: 'Bottlenecks by work group', watchGroup: 'Group to watch', planLine: 'Vertical mark: planned progress based on the group’s start and deadline.',
      workload: 'Workload by assignee', openCol: 'Open', doneCol: 'Done', lateDays: '{n} days late', leftDays: '{n} days left', waitDays: 'waiting {n} days',
      customerRequests: 'Customer requests', reqSent: 'sent', reqPending: 'awaiting acceptance', reqDoing: 'in progress', reqDone: 'done',
      avgAccept: 'Average time to accept', avgResolve: 'average time to resolve', waitingLongest: 'Waiting longest', mostLate: 'Most delayed completions',
      planQuality: 'Plan quality', unplannedPct: '{n}% of tasks missing a plan', planOk: 'Fully planned', noDeadlineN: '{n} tasks without a deadline', noGroupN: '{n} tasks without a group',
      planWarn: 'These tasks are excluded from the timeline, forecast and on-time rate, so figures may be skewed.', noDeadline: 'no deadline',
      snapPoint: '{d}: {p}% complete ({a}/{b}), {o} overdue', calculating: 'Calculating…', loadFailed: 'Could not load metrics', noProjects: 'No open projects',
    },
  };

  const UI = {
    lang: store.get('cp_lang') === 'en' ? 'en' : 'vi',
    theme: ['light', 'dark'].includes(store.get('cp_theme')) ? store.get('cp_theme') : 'auto',
    t(key, vars) {
      let s = (DICT[UI.lang] && DICT[UI.lang][key]) ?? DICT.vi[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(v);
      return s;
    },
    setLang(l) { UI.lang = l === 'en' ? 'en' : 'vi'; store.set('cp_lang', UI.lang); document.documentElement.lang = UI.lang; },
    applyTheme() {
      const root = document.documentElement;
      if (UI.theme === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', UI.theme);
    },
    setTheme(th) { UI.theme = ['light', 'dark'].includes(th) ? th : 'auto'; store.set('cp_theme', UI.theme); UI.applyTheme(); },
    // Nút chọn giao diện + ngôn ngữ cho header. onChange: vẽ lại trang khi đổi ngôn ngữ
    controls() {
      const th = [['auto', '◐', 'themeAuto'], ['light', '☀', 'themeLight'], ['dark', '☾', 'themeDark']];
      return `<div class="seg" role="group" aria-label="${UI.t('theme')}">${th.map(([k, ic, n]) => `<button type="button" data-theme-set="${k}" class="${UI.theme === k ? 'on' : ''}" title="${UI.t('theme')}: ${UI.t(n)}" aria-pressed="${UI.theme === k}">${ic}</button>`).join('')}</div>
        <div class="seg" role="group" aria-label="${UI.t('lang')}">${['vi', 'en'].map((l) => `<button type="button" data-lang-set="${l}" class="${UI.lang === l ? 'on' : ''}" aria-pressed="${UI.lang === l}">${l.toUpperCase()}</button>`).join('')}</div>`;
    },
    bindControls(root, onLang) {
      root.querySelectorAll('[data-theme-set]').forEach((b) => (b.onclick = () => { UI.setTheme(b.dataset.themeSet); root.querySelectorAll('[data-theme-set]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); }));
      root.querySelectorAll('[data-lang-set]').forEach((b) => (b.onclick = () => { if (b.dataset.langSet !== UI.lang) { UI.setLang(b.dataset.langSet); onLang(); } }));
    },
    // ---------- Định dạng ----------
    esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    date(d) { if (!d) return '—'; const [y, m, dd] = d.split('-'); return UI.lang === 'en' ? `${m}/${dd}/${y}` : `${dd}/${m}/${y}`; },
    dateShort(d) { if (!d) return '—'; const [, m, dd] = d.split('-'); return UI.lang === 'en' ? `${m}/${dd}` : `${dd}/${m}`; },
    time(s) { return s ? new Date(s).toLocaleString(UI.lang === 'en' ? 'en-GB' : 'vi-VN') : '—'; },
    monthLabel(d) { return String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); },
    dayMonth(d) { const p = (n) => String(n).padStart(2, '0'); return UI.lang === 'en' ? `${p(d.getMonth() + 1)}/${p(d.getDate())}` : `${p(d.getDate())}/${p(d.getMonth() + 1)}`; },
    duration(h) { if (h == null) return '—'; if (h < 1) return Math.max(1, Math.round(h * 60)) + ' ' + UI.t('minutes'); if (h < 48) return Math.round(h * 10) / 10 + ' ' + UI.t('hours'); return Math.round((h / 24) * 10) / 10 + ' ' + UI.t('days'); },
    signed: (n) => (n > 0 ? '+' : '') + n,
    // ---------- Trạng thái ----------
    STATUS_CLASS: { overdue: 'bad', in_progress: 'info', pending: '', not_started: '', done: 'ok', done_late: 'late', failed: 'bad', archived: '' },
    statusLabel: (s) => UI.t('st_' + s),
    statusChip: (s) => `<span class="chip ${UI.STATUS_CLASS[s] ?? ''}">${UI.esc(UI.t('st_' + s))}</span>`,
    isDone: (s) => s === 'done' || s === 'done_late',
    groupName: (g) => (g ? g : UI.t('noGroup')),
    person: (a) => (a ? a : UI.t('unassigned')),
  };
  UI.applyTheme();
  document.documentElement.lang = UI.lang;

  // ---------- Biểu đồ ----------
  const e = UI.esc;
  UI.trendChart = function (series) {
    if (series.length < 2) return `<p class="muted small">${UI.t('needSnapshots')}${series.length ? ` (${UI.t('haveDays', { n: series.length })}: ${UI.date(series[0].date)}, ${series[0].pct}%)` : ''}.</p>`;
    const W = 560, H = 160, L = 34, R = 10, T = 10, B = 24;
    const x = (i) => L + (i / (series.length - 1)) * (W - L - R), y = (v) => T + (1 - v / 100) * (H - T - B);
    const grid = [0, 50, 100].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="cg"/><text x="${L - 6}" y="${y(v) + 4}" class="ct" text-anchor="end">${v}%</text>`).join('');
    const lbl = [0, series.length - 1].map((i) => `<text x="${x(i)}" y="${H - 6}" class="ct" text-anchor="${i ? 'end' : 'start'}">${UI.dateShort(series[i].date)}</text>`).join('');
    const dots = series.map((s, i) => `<g class="hit"><circle cx="${x(i)}" cy="${y(s.pct)}" r="10" fill="transparent"/><circle cx="${x(i)}" cy="${y(s.pct)}" r="4" class="cd"/><title>${e(UI.t('snapPoint', { d: UI.date(s.date), p: s.pct, a: s.done, b: s.total, o: s.overdue }))}</title></g>`).join('');
    const last = series[series.length - 1];
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${e(UI.t('trendPct'))}">${grid}${lbl}<polyline points="${series.map((s, i) => `${x(i)},${y(s.pct)}`).join(' ')}" class="cl"/>${dots}
      <text x="${x(series.length - 1) - 6}" y="${y(last.pct) - 10}" class="cv" text-anchor="end">${last.pct}%</text></svg>`;
  };
  UI.velocityChart = function (weeks) {
    const W = 360, H = 150, B = 26, T = 18, max = Math.max(1, ...weeks.map((w) => w.done)), bw = (W - 20) / weeks.length;
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${e(UI.t('velocity'))}">${weeks.map((w, i) => {
      const h = (w.done / max) * (H - B - T), x0 = 10 + i * bw + 6, wd = bw - 12;
      return `<g class="hit"><rect x="${x0}" y="${T}" width="${wd}" height="${H - B - T}" fill="transparent"/>
        ${w.done ? `<path d="M${x0},${H - B} v${-h + 4} q0,-4 4,-4 h${wd - 8} q4,0 4,4 v${h - 4} z" class="${w.current ? 'cb2' : 'cb'}"/>` : ''}
        <text x="${x0 + wd / 2}" y="${H - B - h - 5}" class="cv" text-anchor="middle">${w.done}</text>
        <text x="${x0 + wd / 2}" y="${H - 8}" class="ct" text-anchor="middle">${UI.dateShort(w.week)}</text>
        <title>${e(UI.t('weekOf', { d: UI.date(w.week) }))}${w.current ? ' ' + e(UI.t('thisWeek')) : ''}: ${e(UI.t('doneInWeek', { n: w.done }))}</title></g>`; }).join('')}
      <line x1="10" x2="${W - 10}" y1="${H - B}" y2="${H - B}" class="ca"/></svg>`;
  };
  UI.itemList = function (items, extra, empty) {
    return items.length ? `<table class="compact"><tbody>${items.map((x) => `<tr><td class="muted small nowrap">${e(x.code)}</td><td>${e(x.name)}<div class="muted small">${e(UI.groupName(x.group))} · ${e(UI.person(x.assignee))}</div></td><td class="small nowrap" style="text-align:right">${extra(x)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted small">${e(empty)}</p>`;
  };
  UI.schedChip = (label) => `<span class="chip ${label === 'behind' ? 'bad' : label === 'no_data' ? '' : 'ok'}">${e(UI.t('sch_' + label))}</span>`;

  // Dashboard insight của 1 dự án (dùng ở trang quản trị)
  UI.renderInsights = function (i) {
    const t = UI.t, s = i.schedule, f = i.forecast, o = i.onTime, wc = i.trend.weekCompare;
    return `
    <div class="grid kpis">
      <div class="card kpi"><span>${t('planVsActual')}</span><b>${s.pct}%</b>
        <div class="bar plan" title="${s.pct}% · ${t('planPct', { n: s.expectedPct ?? '—' })}"><i style="width:${s.pct}%"></i>${s.expectedPct != null ? `<s style="left:${s.expectedPct}%"></s>` : ''}</div>
        <span>${UI.schedChip(s.label)} ${s.expectedPct != null ? `${t('planPct', { n: s.expectedPct })} (${UI.signed(s.gap)} ${t('points')})` : ''}</span></div>
      <div class="card kpi"><span>${t('onTimeRate')}</span><b>${o.rate != null ? o.rate + '%' : '—'}</b><span>${t('onTimeOf', { a: o.onTime, b: o.measured })}${o.late ? ' · ' + t('avgLate', { n: o.avgLateDays }) : ''}</span></div>
      <div class="card kpi"><span>${t('overdue')}</span><b style="color:${i.overdue.count ? 'var(--bad)' : 'inherit'}">${i.overdue.count}</b><span>${i.overdue.count ? t('avgOverdue', { n: i.overdue.avgDays }) : t('noOverdueShort')}</span></div>
      <div class="card kpi"><span>${t('risk7')}</span><b style="color:${i.risk7.notStarted ? 'var(--late)' : 'inherit'}">${i.risk7.due}</b><span>${t('dueNotStarted', { n: i.risk7.notStarted })}</span></div>
      <div class="card kpi"><span>${t('forecastDone')}</span><b style="font-size:19px">${f.remaining === 0 ? t('finished') : UI.date(f.date)}</b>
        <span>${t('remaining', { n: f.remaining, v: f.perWeek ?? 0 })}${f.willMeet != null ? `<br><span class="chip ${f.willMeet ? 'ok' : 'bad'}">${f.willMeet ? t('meets', { d: UI.date(f.target) }) : t('misses', { n: f.daysVsTarget, d: UI.date(f.target) })}</span>` : ''}</span></div>
    </div>
    ${wc ? `<div class="card wc"><b>${t('vsLastWeek')}</b> (${UI.date(wc.from)}): <b>${UI.signed(wc.pctDelta)} ${t('pctPoints')}</b> · ${t('moreDone', { n: wc.doneDelta })} · ${t('overdueChange')} <b style="color:${wc.overdueDelta > 0 ? 'var(--bad)' : 'var(--ok)'}">${UI.signed(wc.overdueDelta)}</b></div>` : ''}
    <div class="row2" style="margin-top:16px">
      <div class="card"><h3>${t('trendPct')} <span class="muted small">${t('fromSnapshot')}</span></h3>${UI.trendChart(i.trend.series)}</div>
      <div class="card"><h3>${t('velocity')} <span class="muted small">${t('perWeekAvg', { n: i.velocity.avgPerWeek ?? 0 })}${i.velocity.trend === 'up' ? ' ↑' : i.velocity.trend === 'down' ? ' ↓' : ''}</span></h3>${UI.velocityChart(i.velocity.weeks)}</div>
    </div>
    <div class="row2" style="margin-top:16px">
      <div class="card"><h3>${t('bottleneck')}</h3>
        ${i.bottleneck ? `<div class="msg err" style="margin:0 0 10px">${t('watchGroup')}: <b>${e(UI.groupName(i.bottleneck.name))}</b> · ${i.bottleneck.pct}%${i.bottleneck.expectedPct != null ? ' / ' + t('planPct', { n: i.bottleneck.expectedPct }) : ''}${i.bottleneck.overdue ? ' · ' + t('overdueN', { n: i.bottleneck.overdue }) : ''}</div>` : ''}
        ${i.groups.map((g) => `<div class="gp" title="${e(UI.groupName(g.name))}: ${g.done}/${g.total}">
          <div class="flex" style="justify-content:space-between"><span>${e(UI.groupName(g.name))}</span><span class="small"><b>${g.pct}%</b> <span class="muted">· ${g.done}/${g.total}${g.overdue ? ` · <span style="color:var(--bad)">${t('overdueN', { n: g.overdue })}</span>` : ''}</span></span></div>
          <div class="bar plan"><i style="width:${g.pct}%"></i>${g.expectedPct != null ? `<s style="left:${g.expectedPct}%"></s>` : ''}</div></div>`).join('') || `<p class="muted small">${t('none')}</p>`}
        <p class="muted small">${t('planLine')}</p></div>
      <div class="card"><h3>${t('workload')}</h3>
        <table class="compact"><thead><tr><th>${t('assignee')}</th><th>${t('openCol')}</th><th>${t('overdue')}</th><th>${t('doneCol')}</th></tr></thead><tbody>
        ${i.workload.map((w) => `<tr><td>${e(UI.person(w.assignee))}</td><td>${w.open}</td><td ${w.overdue ? 'style="color:var(--bad);font-weight:600"' : ''}>${w.overdue}</td><td>${w.done}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="row2" style="margin-top:16px">
      <div class="card"><h3 style="color:var(--bad)">${t('overdue')} (${i.overdue.count})</h3>${UI.itemList(i.overdue.items, (x) => `<span style="color:var(--bad)">${t('lateDays', { n: x.daysLate })}</span>`, t('noOverdue'))}
        <h3 style="margin-top:16px">${t('dueIn7')} (${i.risk7.due})</h3>${UI.itemList(i.risk7.items, (x) => `${UI.statusChip(x.status)}<div class="muted">${t('leftDays', { n: x.daysLeft })}</div>`, t('noDue'))}</div>
      <div class="card"><h3>${t('customerRequests')}</h3>
        <div class="grid mini"><div><b>${i.requests.total}</b><span>${t('reqSent')}</span></div><div><b>${i.requests.pending}</b><span>${t('reqPending')}</span></div><div><b>${i.requests.inProgress}</b><span>${t('reqDoing')}</span></div><div><b>${i.requests.done}</b><span>${t('reqDone')}</span></div></div>
        <p class="small">${t('avgAccept')}: <b>${UI.duration(i.requests.avgAcceptHours)}</b> · ${t('avgResolve')}: <b>${UI.duration(i.requests.avgDoneDays != null ? i.requests.avgDoneDays * 24 : null)}</b></p>
        ${i.requests.oldestPending.length ? `<h3>${t('waitingLongest')}</h3>${UI.itemList(i.requests.oldestPending, (x) => t('waitDays', { n: x.waitingDays }), '')}` : ''}
        ${o.worst.length ? `<h3 style="margin-top:12px">${t('mostLate')}</h3>${UI.itemList(o.worst, (x) => `<span class="chip late">${t('lateDays', { n: x.daysLate })}</span>`, '')}` : ''}</div>
    </div>
    <div class="card" style="margin-top:16px"><h3>${t('planQuality')}</h3>
      <p class="small">${i.planning.unplanned ? `<span class="chip warn">${t('unplannedPct', { n: i.planning.unplannedPct })}</span> ` : `<span class="chip ok">${t('planOk')}</span> `}
        ${t('noDeadlineN', { n: i.planning.noDeadline })} · ${t('noGroupN', { n: i.planning.noGroup })}. ${i.planning.unplanned ? t('planWarn') : ''}</p>
      ${i.planning.items.length ? UI.itemList(i.planning.items, (x) => (x.deadline ? '' : t('noDeadline')), '') : ''}</div>`;
  };

  window.UI = UI;
})();
