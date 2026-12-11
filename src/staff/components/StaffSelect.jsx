import { useEffect, useRef, useState } from 'react';
import { api } from '../../shared/lib/api.js';
import { useAsync } from '../../shared/lib/hooks.js';
import { ErrorAlert } from '../../shared/ui/ui.jsx';
import { Summary, TDialog } from './dialogs.jsx';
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
  // Chỉ có một người để chọn (thường mỗi ngày một bác sĩ trực): chọn sẵn người đó
  const only = !loading && !loadError && items.length === 1 ? items[0].value : null;
  useEffect(() => {
    if (only != null && !value && !isOffShiftError(error)) onChange(only);
  }, [only, value]); // eslint-disable-line react-hooks/exhaustive-deps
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
      {!loading && !loadError && items.length === 0 ? (
        scheduled && shift ? null : (
          <p id={id} className="t-dashed" style={{ margin: 0 }}>
            {exclude ? `Chưa có ${role === 'DOCTOR' ? 'bác sĩ' : 'kỹ thuật viên'} nào khác đang hoạt động.` : `Chưa có ${role === 'DOCTOR' ? 'bác sĩ' : 'kỹ thuật viên'} nào đang hoạt động.`}
          </p>
        )
      ) : (
        <TPicker id={id} value={value} onChange={onChange} items={items} busy={loading} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined} />
      )}
      <FieldError id={`${id}-err`}>{error}</FieldError>
      <ErrorAlert error={loadError} />
    </div>
  );
}

const WHO = { DOCTOR: 'Bác sĩ', TECHNICIAN: 'Kỹ thuật viên' };

/**
 * Hộp đổi người phụ trách: xem người hiện tại, chọn người mới rồi gửi POST url với { [field]: id }.
 * summary: các dòng tóm tắt bệnh nhân (dạng Summary). onDone nhận trạng thái hàng đợi server trả về.
 */
export function TransferDialog({ title, role, field, url, summary = [], current, currentName, submitLabel = title, onClose, onDone }) {
  const [value, setValue] = useState('');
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
    <TDialog title={title} width={560} onClose={onClose}>
      <div className="t-dialog-body">
        <Summary items={[...summary, [`${WHO[role]} hiện tại`, currentName || `Chưa giao ${WHO[role].toLowerCase()}`, null, Boolean(currentName)]]} />
        <StaffSelect id={`tf-${field}`} role={role} label={`${WHO[role]} mới`} exclude={current} value={value} onChange={setValue} error={fieldError} />
        {!fieldError && <ErrorAlert error={error} />}
        <div className="t-actions">
          <button type="button" className="t-btn t-btn-primary t-btn-bold t-btn-grow" disabled={pending || !value} onClick={submit}>
            {pending ? 'Đang lưu…' : submitLabel}
          </button>
          <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 28px' }} onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </TDialog>
  );
}
