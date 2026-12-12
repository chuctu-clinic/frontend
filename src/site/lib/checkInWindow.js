import { RECEIVING_HOURS } from '../../shared/domain/constants.js';

// Khoảng giờ check-in in trên phiếu khám. Chỉ để hiển thị: server xếp nhóm ưu tiên và chặn check-in ngoài giờ nhận bệnh.

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fromMin = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

/**
 * Khoảng giờ check-in để được xếp ưu tiên: từ trước khung giờ `early` phút tới khi khung giờ kết thúc (BR.29), nhưng không ra
 * ngoài giờ nhận bệnh. Khung 8:00 bắt đầu từ 8:00 (chưa mở cửa thì chưa check-in được), khung 16:00 kết thúc lúc 16:30.
 */
export function checkInWindow(start, { early = 15, length = 60, open = RECEIVING_HOURS.open, close = RECEIVING_HOURS.close } = {}) {
  const s = toMin(start);
  return [fromMin(Math.max(s - early, toMin(open))), fromMin(Math.min(s + length, toMin(close)))];
}
