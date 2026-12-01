// Insight báo cáo tiến độ triển khai, tính từ task (cấp cao nhất) + snapshot hằng ngày.
// Hàm thuần: không đọc database, dễ kiểm tra.
const DAY = 864e5;
const D = (s) => new Date(s + 'T00:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const days = (a, b) => Math.round((D(b) - D(a)) / DAY); // b - a
const addDays = (s, n) => iso(new Date(D(s).getTime() + n * DAY));
const isDone = (s) => s === 'done' || s === 'done_late';
const notStarted = (s) => s === 'not_started' || s === 'pending';
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
const pick = (t, extra = {}) => ({ code: t.code, name: t.name, deadline: t.deadline, assignee: t.assignee, group: t.group, ...extra });
const mondayOf = (s) => { const d = D(s); const wd = (d.getUTCDay() + 6) % 7; return addDays(s, -wd); };

function compute({ tasks, snapshots, today, requestGroup }) {
  const t = tasks; // đã lọc: task cấp cao nhất, không tính lưu trữ
  const done = t.filter((x) => isDone(x.status));
  const open = t.filter((x) => !isDone(x.status) && x.status !== 'failed');
  const pct = t.length ? Math.round((done.length / t.length) * 100) : 0;

  // 1. Tiến độ thực tế so với kế hoạch
  const starts = t.map((x) => x.start || x.deadline).filter(Boolean).sort();
  const ends = t.map((x) => x.deadline).filter(Boolean).sort();
  let schedule = { start: starts[0] || null, end: ends[ends.length - 1] || null, pct, expectedPct: null, gap: null, label: 'no_data' };
  if (schedule.start && schedule.end && schedule.end > schedule.start) {
    const e = Math.max(0, Math.min(100, Math.round((days(schedule.start, today) / days(schedule.start, schedule.end)) * 100)));
    const gap = pct - e;
    schedule = { ...schedule, expectedPct: e, gap, label: gap > 10 ? 'ahead' : gap >= -10 ? 'on_track' : 'behind' };
  }

  // 2. Tỷ lệ đúng hạn
  const withDl = done.filter((x) => x.deadline && x.finished);
  const late = withDl.filter((x) => x.finished > x.deadline);
  const onTime = {
    done: done.length, measured: withDl.length, onTime: withDl.length - late.length, late: late.length,
    rate: withDl.length ? Math.round(((withDl.length - late.length) / withDl.length) * 100) : null,
    avgLateDays: r1(avg(late.map((x) => days(x.deadline, x.finished)))),
    worst: late.map((x) => pick(x, { daysLate: days(x.deadline, x.finished) })).sort((a, b) => b.daysLate - a.daysLate).slice(0, 3),
  };

  // 3. Tồn đọng quá hạn
  const od = t.filter((x) => x.status === 'overdue').map((x) => pick(x, { daysLate: days(x.deadline, today) })).sort((a, b) => b.daysLate - a.daysLate);
  const overdue = { count: od.length, avgDays: r1(avg(od.map((x) => x.daysLate))), items: od.slice(0, 5) };

  // 4. Rủi ro 7 ngày tới
  const d7 = addDays(today, 7);
  const due = open.filter((x) => x.status !== 'overdue' && x.deadline && x.deadline >= today && x.deadline <= d7).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const risk7 = { due: due.length, notStarted: due.filter((x) => notStarted(x.status)).length, items: due.map((x) => pick(x, { status: x.status, daysLeft: days(today, x.deadline) })).slice(0, 8) };

  // 5. Tốc độ hoàn thành theo tuần (6 tuần gần nhất, tuần bắt đầu thứ Hai)
  const thisWeek = mondayOf(today);
  const weeks = [];
  for (let i = 5; i >= 0; i--) {
    const from = addDays(thisWeek, -7 * i), to = addDays(from, 6);
    weeks.push({ week: from, done: done.filter((x) => x.finished && x.finished >= from && x.finished <= to).length, current: i === 0 });
  }
  const full = weeks.filter((w) => !w.current).slice(-4);
  const perWeek = r1(avg(full.map((w) => w.done)));
  const prev = full.slice(-2);
  const velocity = { weeks, avgPerWeek: perWeek, trend: prev.length === 2 ? (prev[1].done > prev[0].done ? 'up' : prev[1].done < prev[0].done ? 'down' : 'flat') : 'flat' };

  // 6. Dự báo ngày hoàn thành
  const remaining = open.length;
  let rate = perWeek;
  if (!rate && done.length) { // chưa có nhịp 4 tuần: dùng nhịp từ lần hoàn thành đầu tiên
    const first = done.map((x) => x.finished).filter(Boolean).sort()[0];
    if (first) rate = (done.length / Math.max(7, days(first, today) + 1)) * 7; // tối thiểu 7 ngày để không ngoại suy từ 1 ngày
  }
  const forecastDate = remaining === 0 ? today : rate ? addDays(today, Math.ceil((remaining / rate) * 7)) : null;
  const forecast = { remaining, perWeek: r1(rate), date: forecastDate, target: schedule.end,
    willMeet: forecastDate && schedule.end ? forecastDate <= schedule.end : null, daysVsTarget: forecastDate && schedule.end ? days(schedule.end, forecastDate) : null };

  // 7. Điểm nghẽn theo nhóm
  const groupNames = [...new Set(t.map((x) => x.group))];
  const groups = groupNames.map((g) => {
    const ts = t.filter((x) => x.group === g), d = ts.filter((x) => isDone(x.status)).length;
    const s = ts.map((x) => x.start || x.deadline).filter(Boolean).sort()[0], e = ts.map((x) => x.deadline).filter(Boolean).sort().pop();
    const expected = s && e && e > s ? Math.max(0, Math.min(100, Math.round((days(s, today) / days(s, e)) * 100))) : null;
    const p = ts.length ? Math.round((d / ts.length) * 100) : 0;
    return { name: g, total: ts.length, done: d, pct: p, expectedPct: expected, overdue: ts.filter((x) => x.status === 'overdue').length, open: ts.length - d };
  }).sort((a, b) => b.overdue - a.overdue || (a.pct - (a.expectedPct ?? a.pct)) - (b.pct - (b.expectedPct ?? b.pct)));
  const bottleneck = groups.find((g) => g.overdue > 0 || (g.expectedPct != null && g.pct + 10 < g.expectedPct)) || null;

  // 8. Tải theo người phụ trách
  const people = [...new Set(t.map((x) => x.assignee || ''))]; // '' = chưa giao
  const workload = people.map((a) => {
    const ts = t.filter((x) => (x.assignee || '') === a);
    return { assignee: a, open: ts.filter((x) => !isDone(x.status)).length, overdue: ts.filter((x) => x.status === 'overdue').length, done: ts.filter((x) => isDone(x.status)).length };
  }).sort((a, b) => b.overdue - a.overdue || b.open - a.open);

  // 9. Phản hồi yêu cầu của khách
  const rq = t.filter((x) => x.group === requestGroup);
  const accepted = rq.filter((x) => x.acceptedAt && x.createdAt);
  const pend = rq.filter((x) => x.raw === 0); // chưa rời trạng thái nháp = chờ tiếp nhận (kể cả đã quá hạn)
  const requests = {
    total: rq.length, pending: pend.length, inProgress: rq.filter((x) => !isDone(x.status) && x.raw !== 0).length, done: rq.filter((x) => isDone(x.status)).length,
    avgAcceptHours: r2(avg(accepted.map((x) => Math.max(0, Date.parse(x.acceptedAt) - x.createdAt * 1000) / 3600e3))),
    avgDoneDays: r2(avg(rq.filter((x) => isDone(x.status) && x.finishedAt && x.createdAt).map((x) => Math.max(0, Date.parse(x.finishedAt) - x.createdAt * 1000) / DAY))),
    oldestPending: pend.map((x) => pick(x, { requester: x.requester, waitingDays: Math.floor((Date.now() - x.createdAt * 1000) / DAY) })).sort((a, b) => b.waitingDays - a.waitingDays).slice(0, 3),
  };

  // 10. Chất lượng kế hoạch
  const noDl = t.filter((x) => !x.deadline), noGroup = t.filter((x) => !x.group);
  const unplanned = t.filter((x) => !x.deadline || !x.group);
  const planning = { total: t.length, noDeadline: noDl.length, noGroup: noGroup.length, unplanned: unplanned.length,
    unplannedPct: t.length ? Math.round((unplanned.length / t.length) * 100) : 0, items: unplanned.slice(0, 5).map((x) => pick(x)) };

  // Xu hướng từ snapshot + so với tuần trước
  const series = snapshots.filter((s) => s.date >= addDays(today, -56)).map((s) => ({ date: s.date, pct: s.pct, overdue: s.overdue, done: s.done, total: s.total }));
  const base = [...snapshots].reverse().find((s) => s.date <= addDays(today, -7)) || null;
  const weekCompare = base ? { from: base.date, pctDelta: pct - base.pct, overdueDelta: od.length - base.overdue, doneDelta: done.length - base.done } : null;

  return { today, schedule, onTime, overdue, risk7, velocity, forecast, groups, bottleneck, workload, requests, planning, trend: { series, weekCompare } };
}

module.exports = { compute, isDone, addDays };
