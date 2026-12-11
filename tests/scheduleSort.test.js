// Sắp xếp bảng Lịch trong ngày: Mới nhất / Theo giờ khám. Chạy: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortSchedule, SORT_NEWEST, SORT_TIME } from '../src/staff/lib/scheduleSort.js';

const D = '2026-12-08T';
const ap = (id, status, slotStart, createdAt, extra = {}) => ({ id, status, slotStart, createdAt, checkin: null, cancelledAt: null, ...extra });
const ids = (list) => list.map((a) => a.id);

test('tất cả + mới nhất: chia nhóm trạng thái, trong nhóm mốc mới nhất trước', () => {
  const items = [
    ap(1, 'BOOKED', '08:00', `${D}07:00:00Z`),
    ap(2, 'CHECKED_IN', '08:00', '2026-12-07T09:00:00Z', { checkin: { checkInTime: `${D}07:30:00Z`, queueNo: 1 } }),
    ap(3, 'COMPLETED', '07:00', `${D}06:00:00Z`),
    ap(4, 'CANCELLED', '07:00', `${D}05:00:00Z`, { cancelledAt: `${D}07:10:00Z` }),
    ap(5, 'IN_PROGRESS', '07:30', `${D}05:30:00Z`),
    ap(6, 'CANCELLED', '09:00', `${D}05:00:00Z`, { cancelledAt: `${D}07:20:00Z` }),
    ap(7, 'COMPLETED', '07:30', `${D}06:30:00Z`),
  ];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'all', sort: SORT_NEWEST })), [2, 1, 5, 7, 3, 6, 4]);
});

test('tất cả + theo giờ khám: chia nhóm trạng thái, trong nhóm theo giờ khám', () => {
  const items = [
    ap(1, 'CANCELLED', '07:00', `${D}01:00:00Z`),
    ap(2, 'BOOKED', '09:00', `${D}02:00:00Z`),
    ap(3, 'COMPLETED', '10:00', `${D}01:00:00Z`),
    ap(4, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, { checkin: { checkInTime: `${D}03:00:00Z` } }),
  ];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'all', sort: SORT_TIME })), [4, 2, 3, 1]);
});

test('mốc lấy giờ muộn nhất trong giờ đặt và giờ check-in, khác định dạng vẫn so đúng', () => {
  const items = [
    ap(1, 'BOOKED', '08:00', `${D}00:30:00Z`),
    ap(2, 'CHECKED_IN', '08:00', '2026-12-07T10:00:00Z', { checkin: { checkInTime: `${D}01:00:00.000Z` } }),
  ];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'all', sort: SORT_NEWEST })), [2, 1]);
});

test('cùng giờ khám giữ thứ tự gốc', () => {
  const items = [ap(1, 'BOOKED', '08:00', `${D}03:00:00Z`), ap(2, 'BOOKED', '08:00', `${D}01:00:00Z`), ap(3, 'BOOKED', '08:00', `${D}02:00:00Z`)];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'all', sort: SORT_TIME })), [1, 2, 3]);
});

test('checkin null (đã hoàn tác) không lỗi, xếp theo giờ đặt', () => {
  const items = [ap(1, 'BOOKED', '08:00', `${D}01:00:00Z`, { checkin: null }), ap(2, 'BOOKED', '08:00', `${D}02:00:00Z`)];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'all', sort: SORT_NEWEST })), [2, 1]);
});

test('tab Đã check-in xếp theo số thứ tự hàng chờ, bỏ qua cách xếp', () => {
  const items = [
    ap(1, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, { checkin: { queueNo: 2, checkInTime: `${D}05:00:00Z` } }),
    ap(2, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, { checkin: { queueNo: null, checkInTime: `${D}06:00:00Z` } }),
    ap(3, 'CHECKED_IN', '09:00', `${D}01:00:00Z`, { checkin: { queueNo: 1, checkInTime: `${D}04:00:00Z` } }),
    ap(4, 'BOOKED', '08:00', `${D}07:00:00Z`),
  ];
  for (const sort of [SORT_NEWEST, SORT_TIME]) assert.deepEqual(ids(sortSchedule(items, { filter: 'CHECKED_IN', sort })), [3, 1, 2]);
});

test('tab một trạng thái khác chỉ giữ trạng thái đó, xếp theo mốc mới nhất', () => {
  const items = [ap(1, 'BOOKED', '08:00', `${D}01:00:00Z`), ap(2, 'COMPLETED', '08:00', `${D}09:00:00Z`), ap(3, 'BOOKED', '09:00', `${D}02:00:00Z`)];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'BOOKED', sort: SORT_NEWEST })), [3, 1]);
});

test('không sửa mảng truyền vào', () => {
  const items = [ap(1, 'BOOKED', '08:00', `${D}01:00:00Z`), ap(2, 'BOOKED', '08:00', `${D}02:00:00Z`)];
  sortSchedule(items, { filter: 'all', sort: SORT_NEWEST });
  assert.deepEqual(ids(items), [1, 2]);
});

test('tab Đã check-in gom theo bác sĩ, trong mỗi bác sĩ theo số thứ tự riêng', () => {
  const ck = (doctorId, doctorName, queueNo) => ({ checkin: { doctorId, doctorName, queueNo, checkInTime: `${D}05:00:00Z` } });
  const items = [
    ap(1, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, ck('9', 'Võ Thị Hoa', 1)),
    ap(2, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, ck('5', 'Đặng Văn An', 2)),
    ap(3, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, ck(null, null, 1)),
    ap(4, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, ck('5', 'Đặng Văn An', 1)),
    ap(5, 'CHECKED_IN', '08:00', `${D}01:00:00Z`, ck('9', 'Võ Thị Hoa', 2)),
  ];
  assert.deepEqual(ids(sortSchedule(items, { filter: 'CHECKED_IN', sort: SORT_NEWEST })), [4, 2, 1, 5, 3]);
});
