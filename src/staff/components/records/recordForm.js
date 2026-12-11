import { HISTORY_ITEMS, buildHistory, parseHistory } from '../../../shared/domain/medicalHistory.js';

// Dữ liệu biểu mẫu phiếu kết quả khám: giá trị trống, chuyển đổi với API, kiểm tra

export const EMPTY_FORM = {
  diagnosis: '',
  pulse: '',
  bpTop: '',
  bpBottom: '',
  acupuncture: '',
  acupressure: '',
  physio: '',
  other: '',
  history: { lines: HISTORY_ITEMS.map(() => null), extra: [] },
  advice: '',
  followUpDate: '',
  doctorName: '',
};

export function fromRecord(r) {
  const [top = '', bottom = ''] = String(r.bloodPressure || '')
    .replace(/[^\d/]/g, '')
    .split('/');
  return {
    diagnosis: r.diagnosis || '',
    pulse: String(r.pulse || '').replace(/\D/g, ''),
    bpTop: top,
    bpBottom: bottom,
    acupuncture: r.treatmentNotes?.acupuncture || '',
    acupressure: r.treatmentNotes?.acupressure || '',
    physio: r.treatmentNotes?.physio || '',
    other: r.treatmentNotes?.other || '',
    history: parseHistory(r.medicalHistory),
    advice: r.advice || '',
    followUpDate: r.followUpDate || '',
    doctorName: r.doctorName || '',
  };
}

export function toPayload(f) {
  const v = (s) => (s && s.trim() ? s.trim() : null);
  return {
    diagnosis: v(f.diagnosis),
    pulse: v(f.pulse),
    bloodPressure: f.bpTop && f.bpBottom ? `${f.bpTop}/${f.bpBottom}` : null,
    treatmentNotes: { acupuncture: v(f.acupuncture), acupressure: v(f.acupressure), physio: v(f.physio), other: v(f.other) },
    medicalHistory: buildHistory(f.history),
    advice: v(f.advice),
    followUpDate: f.followUpDate || null,
    doctorName: v(f.doctorName),
  };
}

export function validateRecord(f) {
  const pulse = Number(f.pulse);
  const top = Number(f.bpTop);
  const bottom = Number(f.bpBottom);
  const bothOrNone = (f.bpTop === '') === (f.bpBottom === '');
  return {
    diagnosis: f.diagnosis.trim() ? null : 'Vui lòng nhập chẩn đoán.',
    pulse: f.pulse === '' || (pulse >= 30 && pulse <= 220) ? null : 'Mạch từ 30 đến 220 lần/phút.',
    bp: !bothOrNone
      ? 'Nhập đủ hai số, ví dụ 130 và 80.'
      : f.bpTop === '' || (top >= 60 && top <= 260 && bottom >= 30 && bottom <= 160 && top > bottom)
        ? null
        : 'Huyết áp chưa hợp lý. Số trên từ 60 đến 260, số dưới từ 30 đến 160 và số trên phải lớn hơn số dưới.',
    advice: f.advice.trim() ? null : 'Vui lòng nhập lời khuyên của bác sĩ.',
  };
}

/** Người đang đăng nhập có phải người lập phiếu không; Quản trị viên sửa được mọi phiếu. */
export function isRecordOwner(record, user) {
  return Boolean(user) && (user.role === 'ADMIN' || String(record.recordedById) === String(user.id));
}

/**
 * Còn sửa được không: chỉ trong 24 giờ kể từ lúc xác nhận, hồ sơ chưa khoá và người sửa là người lập phiếu (server cũng kiểm).
 * owner: người đang đăng nhập có phải người lập phiếu.
 */
export function editState(record, locked, user) {
  const until = record.editableUntil ? new Date(record.editableUntil).getTime() : 0;
  const now = Date.now();
  const owner = isRecordOwner(record, user);
  return { editable: !locked && now <= until && owner, owner, until, left: until - now };
}

/** Lý do không sửa được phiếu (khi editState báo không sửa được). fmtStamp: hàm định dạng giờ của trang. */
export function lockReason(record, locked, st, fmtStamp) {
  if (locked) return 'Hồ sơ đã khoá nên không sửa được phiếu kết quả.';
  if (st.left < 0) return `Phiếu đã khoá: đã quá 24 giờ kể từ lúc xác nhận (${fmtStamp(record.createdAt)}), không sửa được nữa.`;
  const by = record.recordedByName ? `bác sĩ ${record.recordedByName}` : 'bác sĩ khác';
  return `Phiếu này do ${by} lập nên chỉ ${record.recordedByName ? 'bác sĩ đó' : 'người lập phiếu'} sửa được.`;
}
