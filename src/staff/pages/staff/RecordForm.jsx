import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { GENDERS, fmtDate, shortTime, todayVN } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { fmtLeft, fmtStamp } from '../../lib/format.js';
import { focusFirstError } from '../../../site/components/PatientFields.jsx';
import { EMPTY_FORM, editState, fromRecord, toPayload, validateRecord } from '../../components/records/recordForm.js';
import { EditRecordDialog } from '../../components/records/EditRecordDialog.jsx';
import { HistoryTable } from '../../components/records/HistoryTable.jsx';
import { RecordFields } from '../../components/records/RecordFields.jsx';
import { ResultDialog } from '../../components/records/ResultSheet.jsx';
import { VisitSummary } from '../../components/visit/VisitSummary.jsx';
import { can, useSession } from '../../../shared/lib/session.jsx';
import { homeFor } from '../../lib/home.js';

/** Phiếu mới điền sẵn từ khám sơ bộ, báo cáo điều trị (hoặc trang khám sơ bộ khi kết luận luôn) và tên bác sĩ đang lập. */
function prefilled(visit, prefill, user) {
  const src = prefill || visit || {};
  const r = visit?.report || {};
  return fromRecord({
    diagnosis: src.diagnosis ?? src.prelimDiagnosis,
    pulse: src.pulse,
    bloodPressure: src.bloodPressure,
    medicalHistory: src.medicalHistory ?? visit?.medicalHistory,
    treatmentNotes: {
      acupuncture: r.acupuncture,
      acupressure: r.acupressure,
      physio: r.physio,
      other: r.other,
    },
    doctorName: user.role === 'DOCTOR' ? user.fullName : '',
  });
}

/** Lập và sửa phiếu kết quả khám (UC.9.7, UC.9.9, UC.10.4), theo prototype "TiepTan-HoSoChiTiet". */
/** Chỉ nhận đường dẫn trong khu nội bộ. */
const backTo = (back, fallback) => (typeof back === 'string' && back.startsWith('/noi-bo/') ? back : fallback);

export default function RecordForm() {
  const { appointmentId } = useParams();
  useDocumentTitle('Phiếu kết quả khám');
  const appt = useAsync(() => api.get(`/staff/appointments/${appointmentId}`), [appointmentId]);
  const patientId = appt.data?.appointment.patient.id;
  const detail = useAsync(() => (patientId ? api.get(`/staff/patients/${patientId}`) : Promise.resolve(null)), [patientId]);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [tried, setTried] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [saved, setSaved] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const location = useLocation();
  const { user } = useSession();
  const doctor = can(user, 'DOCTOR');

  if (appt.loading || (patientId && detail.loading && !detail.data)) return <Loading />;
  if (appt.error) return <ErrorAlert error={appt.error} />;

  const a = appt.data.appointment;
  const record = appt.data.record;
  const visit = appt.data.visit;
  const p = detail.data?.patient || a.patient;
  const records = detail.data?.records || [];
  // Bác sĩ kết luận khi bệnh nhân đang khám sơ bộ (không cần điều trị) hoặc đã điều trị xong
  const ready = visit && ['EXAMINING', 'WAITING_CONCLUSION'].includes(visit.status);
  const creating = !record && a.status === 'IN_PROGRESS' && !p.isLocked && ready && doctor;
  const showForm = creating || editing;
  const current = form || (record && editing ? fromRecord(record) : creating ? prefilled(visit, location.state?.prefill, user) : EMPTY_FORM);
  const errs = validateRecord(current);
  const visitDate = record?.visitDate || todayVN();
  const st = record ? editState(record, p.isLocked) : null;
  const setCurrent = (fn) => setForm((f) => fn(f || current));

  const review = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return focusFirstError('form.t-panel');
    setDialog({
      type: 'confirm',
      draft: { ...(record || {}), ...toPayload(current), visitDate, appointment: { ticketCode: a.ticketCode } },
    });
  };

  const confirm = async () => {
    setPending(true);
    setError(null);
    try {
      const res = record ? await api.put(`/staff/records/${record.id}`, toPayload(current)) : await api.post(`/staff/appointments/${appointmentId}/record`, toPayload(current));
      appt.setData((d) => ({ ...d, record: res.record, appointment: { ...d.appointment, status: 'COMPLETED' }, visit: d.visit && { ...d.visit, status: 'COMPLETED' } }));
      detail.reload({ silent: true });
      setSaved({ fresh: !record, record: res.record });
      setEditing(false);
      setForm(null);
      setTried(false);
      setDialog(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err);
      setDialog(null);
    } finally {
      setPending(false);
    }
  };

  const startEdit = () => {
    setForm(fromRecord(record));
    setEditing(true);
    setTried(false);
    setDialog(null);
  };

  const savedState = saved ? editState(saved.record, p.isLocked) : null;

  return (
    <>
      {/* Về đúng trang đã mở phiếu (Hàng đợi, Lịch trong ngày…); mở thẳng bằng đường dẫn thì về hồ sơ bệnh nhân */}
      <Link to={backTo(location.state?.back, `/noi-bo/benh-nhan/${p.id}`)} className="t-back">
        <Icon name="arrowLeft" size={22} />
        Quay lại
      </Link>

      {saved && (
        <div role="status" className="t-done">
          <span className="t-done-badge" aria-hidden="true">
            <Icon name="check" size={26} strokeWidth={2.5} />
          </span>
          <div className="t-done-main">
            <div className="t-done-head">
              <p className="t-done-title">{saved.fresh ? 'Đã lưu phiếu kết quả khám' : 'Đã cập nhật phiếu kết quả khám'}</p>
              <span className="t-done-code">{a.ticketCode}</span>
            </div>
            <p className="t-text">
              {saved.fresh ? (
                <>
                  Phiếu khám chuyển sang <strong className="t-strong">Đã hoàn thành</strong>. Bệnh nhân sẽ thấy phiếu này trong tài khoản website.
                </>
              ) : (
                'Bệnh nhân sẽ thấy nội dung mới trong tài khoản website.'
              )}
            </p>
            <p className="t-done-meta">
              <Icon name="clock" size={18} />
              <span>
                Còn sửa được đến <strong className="t-strong">{fmtStamp(savedState.until)}</strong> (24 giờ kể từ lúc xác nhận). Mỗi lần sửa đều được ghi lại.
              </span>
            </p>
            <div className="t-done-actions">
              <button type="button" className="t-btn t-btn-ghost" onClick={() => setDialog({ type: 'view', record: saved.record })}>
                <Icon name="eye" size={20} />
                Xem phiếu kết quả
              </button>
              {savedState.editable && doctor && (
                <button type="button" className="t-btn t-btn-ghost" onClick={startEdit}>
                  <Icon name="edit" size={20} />
                  Sửa phiếu
                </button>
              )}
              <Link to={homeFor(user)} className="t-btn t-btn-primary t-done-home">
                {user.role === 'DOCTOR' ? 'Về Khám bệnh' : 'Về trang chính'}
                <Icon name="arrowRight" size={20} />
              </Link>
            </div>
          </div>
        </div>
      )}

      <section aria-labelledby="bn-tieude" className="t-panel" style={{ gap: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
          <span className="t-avatar">
            <Icon name="user" size={36} strokeWidth={1.75} />
          </span>
          <div style={{ flex: '999 1 300px', minWidth: 0 }}>
            <p className="t-muted" style={{ marginBottom: 2, fontWeight: 600 }}>
              Thông tin bệnh nhân
            </p>
            <h1 id="bn-tieude" className="t-h1">
              {p.fullName}
            </h1>
          </div>
          {p.isLocked ? (
            <span className="t-chip t-chip-done" style={{ padding: '6px 16px' }}>
              <Icon name="lock" size={20} />
              Hồ sơ đã khoá
            </span>
          ) : (
            <span className="t-chip t-chip-green" style={{ padding: '8px 16px', gap: 8 }}>
              <Icon name="checkCircle" size={20} />
              Hồ sơ đang hoạt động
            </span>
          )}
        </div>
        <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: '16px 24px', paddingTop: 18, borderTop: '1px solid var(--line-soft)' }}>
          {[
            ['Mã bệnh nhân', <strong key="m">{p.patientCode}</strong>],
            ['Năm sinh · Giới tính', `${p.birthYear || '—'} · ${GENDERS[p.gender] || 'Chưa cập nhật'}`],
            ['Số điện thoại', p.phone || '—'],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="t-label" style={{ color: 'var(--ink-500)' }}>
                {label}
              </dt>
              <dd style={{ marginTop: 2, color: 'var(--ink-900)' }}>{value}</dd>
            </div>
          ))}
          <div style={{ gridColumn: '1 / -1' }}>
            <dt className="t-label" style={{ color: 'var(--ink-500)' }}>
              Địa chỉ
            </dt>
            <dd style={{ marginTop: 2, color: 'var(--ink-900)' }}>{p.address || 'Chưa cập nhật'}</dd>
          </div>
        </dl>
      </section>

      {!saved && <VisitSummary visit={visit} />}

      {record && !editing && !saved && (
        <section aria-labelledby="dc-tieude" className="t-panel" style={{ gap: 18 }}>
          <h2 id="dc-tieude" className="t-h2">
            Phiếu kết quả khám
          </h2>
          <p className="t-text">
            Phiếu khám <strong className="t-strong">{a.ticketCode}</strong> đã có phiếu kết quả, mỗi phiếu khám chỉ có một phiếu kết quả.
          </p>
          <p className={`${st.editable ? 't-tint-green' : 't-tint-sand'} t-iconrow`} style={{ gap: 10 }}>
            <Icon name={st.editable ? 'clock' : 'lock'} size={22} />
            <span>
              {st.editable
                ? `Phiếu này còn sửa được đến ${fmtStamp(st.until)} (còn ${fmtLeft(st.left)}).`
                : p.isLocked
                  ? 'Hồ sơ đã khoá nên không sửa được phiếu kết quả.'
                  : `Phiếu đã khoá: đã quá 24 giờ kể từ lúc xác nhận (${fmtStamp(record.createdAt)}), không sửa được nữa.`}
            </span>
          </p>
          <div className="t-actions" style={{ gap: 12 }}>
            <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 20px' }} onClick={() => setDialog({ type: 'view', record })}>
              <Icon name="eye" size={20} />
              Xem phiếu kết quả
            </button>
            {st.editable && doctor && (
              <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 20px' }} onClick={startEdit}>
                <Icon name="edit" size={20} />
                Sửa phiếu
              </button>
            )}
          </div>
        </section>
      )}

      {!record && !creating && (
        <section className="t-panel">
          <h2 className="t-h2">Phiếu kết quả khám</h2>
          <p className="t-text">
            {p.isLocked
              ? 'Hồ sơ đang bị khoá nên không ghi nhận lượt khám mới.'
              : a.status === 'CHECKED_IN'
                ? 'Bệnh nhân đã check-in, đang chờ bác sĩ gọi vào khám.'
                : visit && ['WAITING_TREATMENT', 'IN_ROOM'].includes(visit.status)
                  ? 'Bệnh nhân đang điều trị. Bác sĩ kết luận sau khi kỹ thuật viên lưu báo cáo điều trị.'
                  : a.status === 'IN_PROGRESS' && !doctor
                    ? 'Bác sĩ sẽ lập phiếu kết quả sau khi khám xong. Bệnh nhân xem được kết quả trên website khi phiếu đã lưu.'
                    : 'Chỉ lập phiếu kết quả cho người đang được khám. Phiếu khám này hiện ở trạng thái khác, chưa có phiếu kết quả.'}
          </p>
        </section>
      )}

      {showForm && (
        <form
          className="t-panel"
          style={{ gap: 28 }}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            review();
          }}
        >
          <h2 className="t-h2">Phiếu kết quả khám</h2>
          <div className="t-tint-gold" style={{ padding: '14px 18px', display: 'flex', flexWrap: 'wrap', gap: '6px 28px' }}>
            <span>
              <strong className="t-strong">Mã phiếu khám:</strong> {a.ticketCode}
            </span>
            <span>
              <strong className="t-strong">{record ? 'Ngày khám:' : 'Giờ hẹn:'}</strong> {record ? fmtDate(record.visitDate) : `${shortTime(a.slotStart)}, ${fmtDate(a.slotDate)}`}
            </span>
          </div>
          {editing && (
            <div role="status" className="t-tint-gold-line t-iconrow" style={{ gap: 12 }}>
              <Icon name="edit" size={22} />
              <p className="t-text">
                <strong className="t-strong">Đang sửa phiếu kết quả khám đã xác nhận.</strong> Còn sửa được đến <strong className="t-strong">{fmtStamp(st.until)}</strong> (còn{' '}
                {fmtLeft(st.left)}).
              </p>
            </div>
          )}
          <RecordFields form={current} setForm={setCurrent} errors={tried ? errs : {}} visitDate={visitDate} withHistory={!(creating && visit)} />
          <ErrorAlert error={error} />
          <div className="t-actions" style={{ alignItems: 'center', paddingTop: 8, borderTop: '1px solid var(--line-soft)' }}>
            <button type="submit" className="t-btn t-btn-primary">
              <Icon name="check" strokeWidth={2.25} />
              {record ? 'Lưu thay đổi' : 'Lưu phiếu kết quả khám'}
            </button>
            {editing && (
              <button
                type="button"
                className="t-btn t-btn-ghost"
                style={{ padding: '0 20px' }}
                onClick={() => {
                  setEditing(false);
                  setForm(null);
                }}
              >
                Huỷ sửa
              </button>
            )}
          </div>
        </form>
      )}

      <section aria-labelledby="ls-tieude" className="t-panel" style={{ gap: 18 }}>
        <h2 id="ls-tieude" className="t-h2">
          Lịch sử khám của hồ sơ này
        </h2>
        {records.length > 0 ? (
          <HistoryTable
            withVitals
            records={records}
            locked={p.isLocked}
            onView={(r) => setDialog({ type: 'view', record: r })}
            onEdit={doctor ? (r) => (r.id === record?.id ? startEdit() : setDialog({ type: 'editOther', record: r })) : null}
          />
        ) : (
          <div className="t-boxed" style={{ padding: '22px 20px' }}>
            <p className="t-text">Hồ sơ này chưa có lượt khám nào.</p>
          </div>
        )}
        <p className="t-iconrow t-text" style={{ gap: 10 }}>
          <Icon name="lock" size={22} />
          Chỉ hiển thị các lượt khám thuộc hồ sơ đang mở. Dữ liệu bệnh nhân, lượt khám và kết quả không bao giờ hiển thị công khai trên website.
        </p>
      </section>

      {dialog?.type === 'confirm' && <ResultDialog draft={dialog.draft} patient={p} pending={pending} onConfirm={confirm} onClose={() => setDialog(null)} />}
      {dialog?.type === 'editOther' && (
        <EditRecordDialog
          record={dialog.record}
          patient={p}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            detail.reload({ silent: true });
          }}
        />
      )}
      {dialog?.type === 'view' && (
        <ResultDialog
          record={dialog.record}
          patient={p}
          locked={p.isLocked}
          onClose={() => setDialog(null)}
          onEdit={!doctor ? null : dialog.record.id === record?.id ? startEdit : () => setDialog({ type: 'editOther', record: dialog.record })}
        />
      )}
    </>
  );
}
