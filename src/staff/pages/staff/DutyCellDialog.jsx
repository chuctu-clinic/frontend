import { useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { fmtDate, weekday } from '../../../shared/lib/format.js';
import { useAsync } from '../../../shared/lib/hooks.js';
import { DUTY_SHIFTS } from '../../../shared/domain/constants.js';
import { TDialog } from '../../components/dialogs.jsx';
import { heldCounts } from '../../lib/duty.js';

const GROUPS = [
  ['DOCTOR', 'Bác sĩ'],
  ['TECHNICIAN', 'Kỹ thuật viên'],
  ['RECEPTIONIST', 'Tiếp tân'],
];

/** Câu cảnh báo khi gỡ bác sĩ / KTV còn giữ bệnh nhân khỏi ca đang diễn ra. */
function heldWarning(person, n) {
  if (person.role === 'DOCTOR') {
    return `BS ${person.fullName} còn ${n} bệnh nhân đang chờ khám. Sau khi lưu, cô chú dùng "Chuyển bác sĩ" ở trang Hàng đợi để chuyển các bệnh nhân này.`;
  }
  return `KTV ${person.fullName} còn ${n} bệnh nhân đang chờ điều trị. Sau khi lưu, cô chú dùng "Chuyển KTV" để chuyển các bệnh nhân này.`;
}

/** Tiêu đề ô: "Ca sáng, Thứ Hai 21/12/2026". */
export function cellTitle(date, shift) {
  return `Ca ${DUTY_SHIFTS[shift].label.toLowerCase()}, ${weekday(date)} ${fmtDate(date)}`;
}

/**
 * Sửa một ô lịch trực: tích chọn người trực ca. current: ô của ca đang diễn ra (cần cảnh báo người còn giữ bệnh nhân).
 * onSaved được gọi sau khi lưu xong để trang tải lại tuần.
 */
export function DutyCellDialog({ date, shift, staff, current, onClose, onSaved }) {
  const { data, error: loadError, loading } = useAsync(() => api.get('/staff/duty-roster/candidates'), []);
  const { data: queue } = useAsync(() => (current ? api.get('/staff/queue') : Promise.resolve(null)), [current]);
  const initial = staff.map((s) => String(s.id));
  const [selected, setSelected] = useState(() => new Set(initial));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const candidates = data?.staff || [];
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Người bị bỏ tích (chỉ tính ở ca đang diễn ra) và số bệnh nhân họ còn giữ
  const removed = current ? staff.filter((s) => !selected.has(String(s.id)) && (s.role === 'DOCTOR' || s.role === 'TECHNICIAN')) : [];
  const counts = queue && removed.length ? heldCounts([...(queue.waiting || []), ...(queue.treatmentWaiting || [])], removed.map((s) => s.id)) : {};
  const warnings = removed.filter((s) => counts[s.id] > 0).map((s) => heldWarning(s, counts[s.id]));

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      await api.put(`/staff/duty-roster/${date}/${shift}`, { userIds: [...selected] });
      onSaved();
    } catch (err) {
      setError(err.fields?.userIds ? { message: err.fields.userIds } : err);
      setPending(false);
    }
  };

  return (
    <TDialog title={cellTitle(date, shift)} width={560} onClose={onClose}>
      <div className="t-dialog-body">
        <ErrorAlert error={loadError} />
        {loading && !data && <Loading />}
        {data &&
          GROUPS.map(([role, label]) => {
            const people = candidates.filter((c) => c.role === role);
            return (
              <fieldset key={role} className="lt-group">
                <legend className="t-label">{label}</legend>
                {people.length === 0 ? (
                  <p className="t-muted">Chưa có tài khoản nào.</p>
                ) : (
                  people.map((p) => {
                    const id = String(p.id);
                    const on = selected.has(id);
                    return (
                      <button key={id} type="button" role="checkbox" aria-checked={on} className="lt-option" onClick={() => toggle(id)}>
                        <span className={`t-check ${on ? 'on' : ''}`} aria-hidden="true">
                          {on && <Icon name="check" size={18} strokeWidth={3} />}
                        </span>
                        {p.fullName}
                      </button>
                    );
                  })
                )}
              </fieldset>
            );
          })}
        {warnings.map((w) => (
          <div key={w} role="status" className="t-tint-gold" style={{ padding: '14px 20px', fontWeight: 600 }}>
            {w}
          </div>
        ))}
        <ErrorAlert error={error} />
        <div className="t-actions">
          <button type="button" className="t-btn t-btn-primary t-btn-bold t-btn-grow" disabled={pending || !data} onClick={submit}>
            Lưu
          </button>
          <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 28px' }} onClick={onClose}>
            Huỷ
          </button>
        </div>
      </div>
    </TDialog>
  );
}
