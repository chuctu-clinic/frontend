// Xử lý mã phiếu khám từ máy quét ở Lịch khám trong ngày. Chạy: npm test.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as scanHelpers from '../src/staff/lib/scan.js';
import { isTicketCode, scanAction } from '../src/staff/lib/scan.js';

const TODAY = '2026-12-08';
const appt = (over) => ({ ticketCode: 'CT-PK-26-0812-004', slotDate: TODAY, status: 'BOOKED', patient: { fullName: 'Nguyễn Văn An' }, ...over });

test('nhận mã phiếu đầy đủ, không phân biệt hoa thường, bỏ khoảng trắng thừa', () => {
  assert.equal(isTicketCode('CT-PK-26-0812-004'), true);
  assert.equal(isTicketCode('ct-pk-26-0812-004'), true);
  assert.equal(isTicketCode('  CT-PK-26-0812-1234\n'), true);
});

test('tên, số điện thoại, mã thiếu phần không phải mã phiếu', () => {
  for (const t of ['Nguyễn Văn An', '0987654321', 'CT-PK-26-0812', 'CT-PK-26-0812-04', 'BN-000123']) assert.equal(isTicketCode(t), false);
});

test('phiếu hôm nay chưa check-in thì mở hộp check-in', () => {
  assert.deepEqual(scanAction(appt(), TODAY), { kind: 'checkin' });
});

test('phiếu đã check-in hoặc đang khám thì báo, không mở hộp', () => {
  const text = 'Bệnh nhân Nguyễn Văn An (phiếu CT-PK-26-0812-004) đã check-in rồi.';
  assert.deepEqual(scanAction(appt({ status: 'CHECKED_IN' }), TODAY), { kind: 'message', text });
  assert.deepEqual(scanAction(appt({ status: 'IN_PROGRESS' }), TODAY), { kind: 'message', text });
});

test('phiếu đã huỷ hoặc đã khám xong thì báo trạng thái, kể cả khác ngày', () => {
  assert.deepEqual(scanAction(appt({ status: 'CANCELLED', slotDate: '2026-12-01' }), TODAY), { kind: 'message', text: 'Phiếu CT-PK-26-0812-004 đã bị huỷ, không check-in được.' });
  assert.deepEqual(scanAction(appt({ status: 'COMPLETED' }), TODAY), { kind: 'message', text: 'Phiếu CT-PK-26-0812-004 đã khám xong.' });
});

test('phiếu ngày khác báo không phải hôm nay', () => {
  assert.deepEqual(scanAction(appt({ slotDate: '2026-12-10' }), TODAY), {
    kind: 'message',
    text: 'Phiếu CT-PK-26-0812-004 là lịch khám ngày 10/12/2026, không phải hôm nay.',
  });
});

test('câu báo chuyển ngày chỉ thêm khi trang thật sự chuyển sang ngày của phiếu', () => {
  const { movedNote } = scanHelpers;
  assert.equal(movedNote('2026-12-10', '2026-12-08'), ' Đã chuyển sang ngày 10/12/2026.');
  assert.equal(movedNote('2026-12-08', '2026-12-08'), '');
});

test('Enter đến ngay sau chuỗi phím gõ dồn (máy quét) bị chặn, Enter người bấm thì không', async () => {
  const { createScanGuard } = await import('../src/staff/lib/scan.js');
  const guard = createScanGuard();
  // Người bấm Enter riêng lẻ
  assert.equal(guard({ key: 'Enter', timeStamp: 1000 }), false);
  // Máy quét: các ký tự cách nhau vài ms rồi Enter
  let t = 2000;
  for (const ch of 'CT-PK-26') assert.equal(guard({ key: ch, timeStamp: (t += 5) }), false);
  assert.equal(guard({ key: 'Enter', timeStamp: t + 5 }), true);
  // Một lúc sau người bấm Enter thì vẫn được
  assert.equal(guard({ key: 'Enter', timeStamp: t + 2000 }), false);
  // Phím không phải ký tự (mũi tên) không tính là gõ dồn
  assert.equal(guard({ key: 'ArrowDown', timeStamp: 5000 }), false);
  assert.equal(guard({ key: 'Enter', timeStamp: 5010 }), false);
});
