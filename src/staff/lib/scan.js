// Hàm thuần cho ô tra cứu ở Lịch khám trong ngày (DailySchedule.jsx) khi máy quét mã vạch gõ mã phiếu khám vào.
import { fmtDate } from '../../shared/lib/format.js';

/** Mã phiếu khám đầy đủ, dạng CT-PK-26-2809-004 (không phân biệt hoa thường, bỏ khoảng trắng hai đầu). */
export function isTicketCode(text) {
  return /^CT-PK-\d{2}-\d{4}-\d{3,}$/i.test(String(text ?? '').trim());
}

/**
 * Quét xong làm gì với phiếu tra được (trạng thái phía nhân viên):
 * { kind: 'checkin' } để mở hộp check-in, hoặc { kind: 'message', text } để báo vì sao không check-in.
 */
export function scanAction(appt, today) {
  const code = appt.ticketCode;
  if (appt.status === 'CANCELLED') return { kind: 'message', text: `Phiếu ${code} đã bị huỷ, không check-in được.` };
  if (appt.status === 'COMPLETED') return { kind: 'message', text: `Phiếu ${code} đã khám xong.` };
  if (appt.status === 'CHECKED_IN' || appt.status === 'IN_PROGRESS') {
    return { kind: 'message', text: `Bệnh nhân ${appt.patient?.fullName} (phiếu ${code}) đã check-in rồi.` };
  }
  if (appt.slotDate !== today) {
    return { kind: 'message', text: `Phiếu ${code} là lịch khám ngày ${fmtDate(appt.slotDate)}, không phải hôm nay. Đã chuyển sang ngày đó.` };
  }
  return { kind: 'checkin' };
}
