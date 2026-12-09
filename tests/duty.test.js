// Kiểm tra hàm thuần của lịch trực (chạy: npm test). Câu chữ phải khớp phần giao diện trong Global Constraints.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heldCounts, isOffShiftError, optionsNotice, weekDays } from '../src/staff/lib/duty.js';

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

test('heldCounts: đếm lượt đang giữ của người bị gỡ khỏi ca', () => {
  const items = [
    { status: 'WAITING', doctorId: '1', technicianId: null },
    { status: 'WAITING_TREATMENT', doctorId: '9', technicianId: '2' },
    { status: 'EXAMINING', doctorId: '1', technicianId: null },
  ];
  assert.deepEqual(heldCounts(items, ['1', '2']), { 1: 1, 2: 1 });
  assert.deepEqual(heldCounts(items, ['3']), {});
});
