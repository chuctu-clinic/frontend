// Kiểm tra hàm thuần của lịch trực (chạy: npm test). Câu chữ phải khớp phần giao diện trong Global Constraints.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignedCount, heldCounts, isOffShiftError, optionsNotice, weekDays } from '../src/staff/lib/duty.js';

test('optionsNotice: ngoài giờ trực', () => {
  assert.equal(optionsNotice('DOCTOR', { scheduled: false, shift: null }), 'Ngoài giờ trực, đang hiện tất cả bác sĩ.');
  assert.equal(optionsNotice('TECHNICIAN', { scheduled: false, shift: null }), 'Ngoài giờ trực, đang hiện tất cả kỹ thuật viên.');
});

test('optionsNotice: ca chưa có lịch trực', () => {
  assert.equal(optionsNotice('DOCTOR', { scheduled: false, shift: 'MORNING' }), 'Ca này chưa có lịch trực, đang hiện tất cả bác sĩ.');
  assert.equal(optionsNotice('TECHNICIAN', { scheduled: false, shift: 'AFTERNOON' }), 'Ca này chưa có lịch trực, đang hiện tất cả kỹ thuật viên.');
});

test('optionsNotice: hết người khác trực ca này', () => {
  assert.equal(optionsNotice('DOCTOR', { scheduled: true, shift: 'MORNING' }, { emptyAfterExclude: true }), 'Không có bác sĩ nào khác trực ca này.');
  assert.equal(optionsNotice('TECHNICIAN', { scheduled: true, shift: 'MORNING' }, { emptyAfterExclude: true }), 'Không có kỹ thuật viên nào khác trực ca này.');
});

test('optionsNotice: có lịch và còn người thì không cảnh báo', () => {
  assert.equal(optionsNotice('DOCTOR', { scheduled: true, shift: 'MORNING' }, { emptyAfterExclude: false }), null);
  assert.equal(optionsNotice('DOCTOR', { scheduled: true, shift: 'MORNING' }), null);
});

test('isOffShiftError: đúng hai câu của server', () => {
  assert.equal(isOffShiftError('Bác sĩ này không trực ca hiện tại.'), true);
  assert.equal(isOffShiftError('Kỹ thuật viên này không trực ca hiện tại.'), true);
  assert.equal(isOffShiftError('Chọn bác sĩ khám.'), false);
  assert.equal(isOffShiftError(undefined), false);
});

test('weekDays: 7 ngày từ thứ Hai, qua năm mới', () => {
  const days = weekDays('2026-12-28');
  assert.equal(days.length, 7);
  assert.equal(days[0], '2026-12-28');
  assert.equal(days[6], '2027-01-03');
});

test('heldCounts: đếm lượt chờ điều trị của kỹ thuật viên bị gỡ khỏi ca; hàng chờ khám chung không tính', () => {
  const items = [
    { status: 'WAITING', doctorId: null, technicianId: null },
    { status: 'WAITING_TREATMENT', doctorId: '9', technicianId: '2' },
    { status: 'EXAMINING', doctorId: '1', technicianId: null },
  ];
  assert.deepEqual(heldCounts(items, ['1', '2']), { 2: 1 });
  assert.deepEqual(heldCounts(items, ['3']), {});
});

test('đếm bệnh nhân một người đang phụ trách: bác sĩ ở mọi bước chưa xong, kỹ thuật viên khi chờ hoặc đang điều trị', () => {
  const v = (status, doctorId, technicianId = null) => ({ status, doctorId, technicianId });
  const queue = {
    waiting: [v('WAITING', null), v('WAITING', null)],
    examining: [v('EXAMINING', '1'), v('EXAMINING', '2')],
    treatmentWaiting: [v('WAITING_TREATMENT', '2', '7')],
    seats: [{ seatNo: 1, empty: true }, { seatNo: 2, ...v('IN_ROOM', '1', '7') }],
    awaitingConclusion: [v('WAITING_CONCLUSION', '1', '7')],
  };
  assert.equal(assignedCount(queue, 1, 'DOCTOR'), 3);
  assert.equal(assignedCount(queue, '2', 'DOCTOR'), 2);
  assert.equal(assignedCount(queue, '7', 'TECHNICIAN'), 2);
  assert.equal(assignedCount(queue, '7', 'RECEPTIONIST'), 0);
  assert.equal(assignedCount(null, '1', 'DOCTOR'), 0);
});
