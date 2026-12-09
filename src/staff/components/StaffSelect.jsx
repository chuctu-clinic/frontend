import { useEffect, useRef, useState } from 'react';
import { api } from '../../shared/lib/api.js';
import { useAsync } from '../../shared/lib/hooks.js';
import { ErrorAlert } from '../../shared/ui/ui.jsx';
import { TDialog } from './dialogs.jsx';
import { FieldError, TPicker } from './fields.jsx';
import { isOffShiftError, optionsNotice } from '../lib/duty.js';

// Chọn người phụ trách bệnh nhân: lễ tân chọn bác sĩ khám, bác sĩ chọn kỹ thuật viên điều trị

const LABELS = { DOCTOR: 'Bác sĩ khám', TECHNICIAN: 'Kỹ thuật viên điều trị' };

/** Danh sách bác sĩ hoặc kỹ thuật viên (chỉ người trực ca hiện tại khi ca đã có lịch), dạng items của TPicker. */
export function useStaffOptions(role) {
  const { data, error, loading, reload } = useAsync(() => api.get(`/staff/staff-options?role=${role}`), [role]);
  const items = (data?.staff || []).map((s) => ({ value: s.id, label: s.fullName }));
  return { items, error, loading, scheduled: Boolean(data?.scheduled), shift: data ? (data.shift ?? null) : undefined, reload };
}

/** Ô chọn bác sĩ / kỹ thuật viên (role: DOCTOR | TECHNICIAN). error: câu lỗi trường từ server. exclude: id không cho chọn. */
export function StaffSelect({ id, role, value, onChange, error, label = LABELS[role], exclude }) {
  const { items: all, error: loadError, loading, scheduled, shift, reload } = useStaffOptions(role);
  const items = exclude ? all.filter((i) => i.value !== exclude) : all;
  const notice = loading || shift === undefined ? null : optionsNotice(role, { scheduled, shift }, { emptyAfterExclude: items.length === 0 });
  // Người đã hết ca: tải lại danh sách và bỏ lựa chọn, mỗi lỗi một lần
  const handled = useRef(null);
  useEffect(() => {
    if (!isOffShiftError(error)) {
      handled.current = null;
      return;
    }
    if (handled.current === error) return;
    handled.current = error;
    reload();
    onChange('');
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="t-field" style={{ gap: 10 }}>
      <label htmlFor={id} className="t-label">
        {label} <span className="t-req">*</span>
      </label>
      {notice && (
        <div role="status" className="t-tint-gold" style={{ padding: '14px 20px', fontWeight: 600 }}>
          {notice}
        </div>
      )}
      <TPicker id={id} value={value} onChange={onChange} items={items} busy={loading} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined} />
      <FieldError id={`${id}-err`}>{error}</FieldError>
      <ErrorAlert error={loadError} />
    </div>
  );
}

/**
 * Hộp chuyển người phụ trách: chọn người mới rồi gửi POST url với { [field]: id }.
 * onDone nhận trạng thái hàng đợi server trả về.
 */
export function TransferDialog({ title, role, field, url, patientName, current, onClose, onDone }) {
  const [value, setValue] = useState(current || '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      onDone(await api.post(url, { [field]: value || null }));
    } catch (err) {
      setError(err);
      setPending(false);
    }
  };
  const fieldError = error?.fields?.[field];
  return (
    <TDialog title={title} subtitle={patientName} width={560} onClose={onClose}>
      <div className="t-dialog-body">
        <StaffSelect id={`tf-${field}`} role={role} value={value} onChange={setValue} error={fieldError} exclude={current} />
        {!fieldError && <ErrorAlert error={error} />}
        <div className="t-actions">
          <button type="button" className="t-btn t-btn-primary t-btn-bold t-btn-grow" disabled={pending || !value || value === current} onClick={submit}>
            Chuyển
          </button>
          <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
            Huỷ
          </button>
        </div>
      </div>
    </TDialog>
  );
}
