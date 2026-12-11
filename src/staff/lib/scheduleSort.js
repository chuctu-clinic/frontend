// Sắp xếp bảng Lịch trong ngày (hàm thuần để test bằng node --test).

export const SORT_NEWEST = 'newest';
export const SORT_TIME = 'time';

/** Nhóm trạng thái ở tab Tất cả: chưa đến và đã check-in trộn chung, rồi đang khám, đã hoàn thành, đã huỷ cuối cùng. */
const GROUP = { BOOKED: 0, CHECKED_IN: 0, IN_PROGRESS: 1, COMPLETED: 2, CANCELLED: 3 };

/** Gom theo bác sĩ được giao: so tên theo thứ tự tiếng Việt, lượt chưa giao bác sĩ đứng sau. */
function byDoctor(x, y) {
  const a = x.checkin?.doctorName;
  const b = y.checkin?.doctorName;
  if (!a || !b) return (a ? 0 : 1) - (b ? 0 : 1);
  return a.localeCompare(b, 'vi') || String(x.checkin.doctorId).localeCompare(String(y.checkin.doctorId));
}

/** Mốc hoạt động gần nhất của phiếu: giờ muộn nhất trong giờ đặt, giờ check-in, giờ huỷ. */
const latest = (a) => Math.max(0, ...[a.createdAt, a.checkin?.checkInTime, a.cancelledAt].map((t) => (t ? Date.parse(t) : NaN)).filter((n) => !Number.isNaN(n)));

/**
 * Lọc theo trạng thái rồi sắp xếp, trả mảng mới. items theo thứ tự server (giờ khám tăng dần), sort ổn định nên giữ thứ tự đó khi bằng nhau.
 * Tab Đã check-in luôn theo hàng chờ, bỏ qua cách xếp: mỗi bác sĩ một hàng (gom theo tên bác sĩ, chưa giao bác sĩ xếp cuối),
 * trong hàng theo số thứ tự.
 */
export function sortSchedule(items, { filter, sort }) {
  const list = filter === 'all' ? [...items] : items.filter((a) => a.status === filter);
  if (filter === 'CHECKED_IN') return list.sort((x, y) => byDoctor(x, y) || (x.checkin?.queueNo ?? 999) - (y.checkin?.queueNo ?? 999));
  const within = sort === SORT_TIME ? (x, y) => String(x.slotStart).localeCompare(String(y.slotStart)) : (x, y) => latest(y) - latest(x);
  return list.sort((x, y) => (GROUP[x.status] ?? 0) - (GROUP[y.status] ?? 0) || within(x, y));
}
