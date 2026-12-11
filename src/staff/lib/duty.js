// Hàm thuần cho lịch trực (không dùng React) để node --test import được.

const NOUN = { DOCTOR: 'bác sĩ', TECHNICIAN: 'kỹ thuật viên' };

/** Câu cảnh báo dưới ô chọn người, hoặc null khi không cần. */
export function optionsNotice(role, { scheduled, shift } = {}, { emptyAfterExclude = false } = {}) {
  const noun = NOUN[role];
  if (!noun) return null;
  if (shift == null) return `Ngoài giờ trực, đang hiện tất cả ${noun}.`;
  if (!scheduled) return `Ca này chưa có lịch trực, đang hiện tất cả ${noun}.`;
  if (emptyAfterExclude) return `Không có ${noun} nào khác trực ca này.`;
  return null;
}

/** Lỗi server báo người được chọn không trực ca hiện tại. */
export function isOffShiftError(message) {
  return message === 'Bác sĩ này không trực ca hiện tại.' || message === 'Kỹ thuật viên này không trực ca hiện tại.';
}

/** 7 ngày ISO (yyyy-mm-dd) bắt đầu từ weekIso (thứ Hai). */
export function weekDays(weekIso) {
  const [y, m, d] = weekIso.split('-').map(Number);
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10));
}

/**
 * Số lượt đang chờ của từng kỹ thuật viên bị gỡ khỏi ca (WAITING_TREATMENT). Hàng chờ khám là hàng chung, chưa gắn bác sĩ,
 * nên gỡ bác sĩ khỏi ca không để lại ai.
 */
export function heldCounts(queueItems, removedIds) {
  const removed = new Set(removedIds.map(String));
  const counts = {};
  const add = (id) => {
    if (id != null && removed.has(String(id))) counts[id] = (counts[id] || 0) + 1;
  };
  for (const item of queueItems) {
    if (item.status === 'WAITING_TREATMENT') add(item.technicianId);
  }
  return counts;
}

/** Mọi lượt còn trong phòng khám của trạng thái hàng đợi (GET /staff/queue): chờ khám, đang khám, điều trị, chờ kết luận. */
export function activeVisits(queue) {
  if (!queue) return [];
  return [...queue.waiting, ...queue.examining, ...queue.treatmentWaiting, ...queue.seats.filter((s) => !s.empty), ...queue.awaitingConclusion];
}

/**
 * Số bệnh nhân hôm nay một người đang phụ trách: bác sĩ ở mọi bước chưa xong, kỹ thuật viên khi bệnh nhân chờ hoặc đang điều
 * trị. Dùng để cảnh báo trước khi khoá tài khoản hay đổi vai trò.
 */
export function assignedCount(queue, userId, role) {
  const id = String(userId);
  return activeVisits(queue).filter((v) =>
    role === 'DOCTOR' ? String(v.doctorId) === id : role === 'TECHNICIAN' ? ['WAITING_TREATMENT', 'IN_ROOM'].includes(v.status) && String(v.technicianId) === id : false,
  ).length;
}
