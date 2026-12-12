// Khoảng giờ check-in in trên phiếu khám. Chạy: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkInWindow } from '../src/site/lib/checkInWindow.js';

test('khung giữa ngày: sớm 15 phút tới hết khung', () => {
  assert.deepEqual(checkInWindow('10:00'), ['9:45', '11:00']);
});

test('khung 8:00: không sớm hơn giờ mở cửa', () => {
  assert.deepEqual(checkInWindow('08:00'), ['8:00', '9:00']);
});

test('khung 16:00: kết thúc lúc hết giờ nhận bệnh 16:30', () => {
  assert.deepEqual(checkInWindow('16:00'), ['15:45', '16:30']);
});

test('nhận số phút sớm và độ dài khung từ server', () => {
  assert.deepEqual(checkInWindow('13:00', { early: 30, length: 30 }), ['12:30', '13:30']);
});
