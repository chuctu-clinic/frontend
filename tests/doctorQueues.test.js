// Chia hàng chờ khám theo bác sĩ cho màn hình phòng chờ. Chạy: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { doctorQueues } from '../src/staff/lib/doctorQueues.js';

const w = (id, doctorId, doctorName) => ({ id, doctorId, doctorName });

test('gom theo bác sĩ, giữ thứ tự server trong mỗi hàng, hàng xếp theo tên, chưa giao bác sĩ ở cuối', () => {
  const waiting = [w(1, '9', 'Võ Thị Hoa'), w(2, null, null), w(3, '5', 'Đặng Văn An'), w(4, '9', 'Võ Thị Hoa'), w(5, '5', 'Đặng Văn An')];
  const groups = doctorQueues(waiting);
  assert.deepEqual(groups.map((g) => g.doctorName), ['Đặng Văn An', 'Võ Thị Hoa', null]);
  assert.deepEqual(groups.map((g) => g.items.map((x) => x.id)), [[3, 5], [1, 4], [2]]);
  assert.deepEqual(groups.map((g) => g.total), [2, 2, 1]);
});

test('giới hạn số dòng chia đều cho các hàng, mỗi hàng ít nhất 3', () => {
  const waiting = Array.from({ length: 8 }, (_, i) => w(i, i % 2 ? '1' : '2', i % 2 ? 'An' : 'Bình'));
  const groups = doctorQueues(waiting, 6);
  assert.deepEqual(groups.map((g) => g.items.length), [3, 3]);
  assert.deepEqual(groups.map((g) => g.total), [4, 4]);
  assert.equal(doctorQueues(waiting.filter((x) => x.doctorId === '1'), 10)[0].items.length, 4);
  assert.deepEqual(doctorQueues([], 10), []);
});
