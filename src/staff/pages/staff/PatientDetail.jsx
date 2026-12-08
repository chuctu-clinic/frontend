import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { RecordQr } from '../../../shared/ui/RecordQr.jsx';
import './patientDetail.css';
import { api } from '../../../shared/lib/api.js';
import { GENDERS, ageFrom, fmtDate } from '../../../shared/lib/format.js';
import { can, isAdmin, useSession } from '../../../shared/lib/session.jsx';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { RELATIONSHIPS } from '../../../shared/domain/constants.js';
import { PatientFields, focusFirstError, patientBody, patientForm, validatePatient } from '../../../site/components/PatientFields.jsx';
import { NoticeDialog, TDialog } from '../../components/dialogs.jsx';
import { TPicker } from '../../components/fields.jsx';
import { EditRecordDialog } from '../../components/records/EditRecordDialog.jsx';
import { HistoryTable } from '../../components/records/HistoryTable.jsx';
import { PrintResult, ResultDialog } from '../../components/records/ResultSheet.jsx';

/** Hồ sơ chưa có ngày sinh đủ (tạo tại quầy chỉ có năm sinh): điền sẵn năm để tiếp tân chọn thêm ngày, tháng. */
function editForm(patient) {
  const form = patientForm(patient);
  if (!patient.dob && patient.birthYear) form.dob = { day: '', month: '', year: String(patient.birthYear) };
  return form;
}

/** Cùng quy tắc như lúc người dùng tạo hồ sơ, trừ quan hệ với người khám (chỉ có nghĩa với tài khoản người dùng). */
function editErrors(form) {
  const { relationship, ...rest } = validatePatient({ ...form, relationship: form.relationship || 'KHAC' });
  return rest;
}

/** Sửa thông tin hồ sơ: đủ các ô như lúc người dùng tạo hồ sơ (UC.9.5). Mã bệnh nhân không đổi. */
function EditPatientDialog({ patient, onClose, onSaved }) {
  const [form, setForm] = useState(() => editForm(patient));
  const [version, setVersion] = useState(patient.updatedAt);
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const server = error?.fields || {};
  // Lỗi địa chỉ của Backend gắn vào ô phường / xã như bên người dùng
  const fe = { ...server, ward: server.address, ...(tried ? editErrors(form) : {}) };

  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(editErrors(form)).length) {
      focusFirstError('.t-dialog');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { relationship, ...body } = patientBody(form);
      const res = await api.patch(`/staff/patients/${patient.id}`, { ...body, expectedUpdatedAt: version });
      onSaved(res.patient);
    } catch (err) {
      // Vừa có người khác đổi hồ sơ: nạp lại để xem thông tin mới rồi mới lưu
      if (err.code === 'STALE') {
        const fresh = (await api.get(`/staff/patients/${patient.id}`)).patient;
        setForm(editForm(fresh));
        setVersion(fresh.updatedAt);
        setTried(false);
      }
      setError(err);
      setPending(false);
      focusFirstError('.t-dialog');
    }
  };

  return (
    <TDialog title="Sửa thông tin hồ sơ" width={760} onClose={onClose}>
      <form className="t-dialog-body a-vars" style={{ padding: '24px 28px 28px', gap: 22 }} onSubmit={submit} noValidate>
        <p className="t-text">
          Mã bệnh nhân <strong className="t-strong">{patient.patientCode}</strong> được cấp một lần và không đổi. Ô có dấu <span className="t-req">*</span> là bắt buộc.
        </p>
        {/* Hồ sơ chính chủ: tài khoản đổi theo; số đăng nhập chỉ đổi ở Quản lý tài khoản */}
        <PatientFields
          id="sua"
          form={form}
          setForm={setForm}
          errors={fe}
          phoneReadOnly={patient.relationship === 'BAN_THAN'}
          phoneNote={patient.relationship === 'BAN_THAN' ? 'Số đăng nhập của tài khoản, đổi ở Quản lý tài khoản.' : undefined}
        />
        {error && !Object.keys(server).length && <ErrorAlert error={error} />}
        <div className="t-actions" style={{ paddingTop: 8, borderTop: '1px solid var(--line-soft)' }}>
          <button type="submit" className="t-btn t-btn-primary" style={{ padding: '0 26px' }} disabled={pending}>
            Lưu thay đổi
          </button>
          <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
            Huỷ
          </button>
        </div>
      </form>
    </TDialog>
  );
}

/** Quan hệ người nhà khi gắn hồ sơ vào tài khoản của người khác (mọi quan hệ trừ Bản thân). */
const FAMILY = Object.entries(RELATIONSHIPS)
  .filter(([value]) => value !== 'BAN_THAN')
  .map(([value, label]) => ({ value, label }));

/** Câu báo sau khi tạo hoặc gắn tài khoản website cho hồ sơ. */
function accountNotice(account, phone) {
  return account === 'CREATED'
    ? `Đã tạo tài khoản website cho số ${phone}. Dặn bệnh nhân: vào website, đăng nhập bằng số điện thoại này để xem phiếu khám và kết quả khám.`
    : `Đã gắn hồ sơ vào tài khoản của số ${phone}. Bệnh nhân thấy hồ sơ và kết quả khám khi đăng nhập.`;
}

/**
 * Tạo hoặc gắn tài khoản website cho hồ sơ chưa thuộc tài khoản nào: số trong hồ sơ là của chính bệnh nhân (tạo tài khoản nếu
 * chưa có) hay của người nhà (gắn vào tài khoản có sẵn của người đó).
 */
function LinkAccountDialog({ patient, onClose, onLinked }) {
  const [relationship, setRelationship] = useState('BAN_THAN');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await api.post(`/staff/patients/${patient.id}/account`, { relationship });
      onLinked(res.patient, res.account);
    } catch (err) {
      setError(err);
      setPending(false);
    }
  };

  return (
    <TDialog title="Tài khoản website" width={640} onClose={onClose}>
      <form className="t-dialog-body" style={{ padding: '24px 28px 28px', gap: 22 }} onSubmit={submit} noValidate>
        <p className="t-text">
          Số điện thoại: <strong className="t-strong">{patient.phone}</strong>
        </p>
        <div className="t-field">
          <span id="tk-qh" className="t-label">
            Số này là của
          </span>
          <div role="radiogroup" aria-labelledby="tk-qh" className="t-seg">
            <button type="button" role="radio" aria-checked={relationship === 'BAN_THAN'} onClick={() => setRelationship('BAN_THAN')}>
              Chính bệnh nhân
            </button>
            <button type="button" role="radio" aria-checked={relationship !== 'BAN_THAN'} onClick={() => relationship === 'BAN_THAN' && setRelationship('CON')}>
              Người nhà
            </button>
          </div>
        </div>
        {relationship !== 'BAN_THAN' && (
          <div className="t-field">
            <label htmlFor="tk-quanhe" className="t-label">
              Bệnh nhân là gì của chủ tài khoản
            </label>
            <TPicker id="tk-quanhe" value={relationship} onChange={setRelationship} items={FAMILY} />
          </div>
        )}
        <ErrorAlert error={error} />
        <div className="t-actions" style={{ paddingTop: 8, borderTop: '1px solid var(--line-soft)' }}>
          <button type="submit" className="t-btn t-btn-primary" style={{ padding: '0 26px' }} disabled={pending}>
            Xác nhận
          </button>
          <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
            Huỷ
          </button>
        </div>
      </form>
    </TDialog>
  );
}

/** Hồ sơ chi tiết, phiếu khám đang chờ, lịch sử khám, khoá/mở khoá (UC.9.3, UC.9.5, UC.9.6, UC.9.8). */
export default function PatientDetail() {
  const { id } = useParams();
  const { user } = useSession();
  const { data, loading, error, setData } = useAsync(() => api.get(`/staff/patients/${id}`), [id]);
  const [dialog, setDialog] = useState(null);
  const [printing, setPrinting] = useState(null);
  const [notice, setNotice] = useState(null);
  useDocumentTitle(data?.patient?.fullName || 'Hồ sơ bệnh nhân');

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const p = data.patient;
  const last = data.records[0]?.visitDate;
  const age = ageFrom(p.birthYear);
  const info = [
    ['Mã bệnh nhân', <strong key="m">{p.patientCode}</strong>],
    ['Họ và tên', p.fullName],
    [
      'Năm sinh',
      <>
        {p.birthYear || '—'} {age > 0 && <span style={{ color: 'var(--ink-500)' }}>({age} tuổi)</span>}
      </>,
    ],
    ['Giới tính', GENDERS[p.gender] || 'Chưa cập nhật'],
    ['Số điện thoại', p.phone || '—'],
    ['Tài khoản website', p.userId ? `Có${p.relationship ? ` — ${RELATIONSHIPS[p.relationship] || p.relationship}` : ''}` : 'Chưa có'],
    ['Địa chỉ', p.address || 'Chưa cập nhật'],
    ['Hồ sơ tạo ngày', fmtDate(p.createdAt)],
    ['Lần khám gần nhất', last ? fmtDate(last) : 'Chưa khám'],
  ];

  const replaceRecord = (rec) => setData((d) => ({ ...d, records: d.records.map((r) => (r.id === rec.id ? { ...r, ...rec } : r)) }));

  return (
    <>
      <Link to="/noi-bo/benh-nhan" className="t-back">
        <Icon name="arrowLeft" size={22} />
        Quay lại danh sách hồ sơ
      </Link>
      {notice && <NoticeDialog onClose={() => setNotice(null)}>{notice}</NoticeDialog>}

      <section className="t-panel t-pd-hero" aria-labelledby="pd-ten">
        <span className="t-avatar t-pd-avatar">
          <Icon name="user" size={40} strokeWidth={1.75} />
        </span>
        <div className="t-pd-id">
          <p className="t-pd-code">Hồ sơ bệnh nhân · {p.patientCode}</p>
          <h1 id="pd-ten" className="t-pd-name">
            {p.fullName}
          </h1>
          <div className="t-pd-chips">
            {p.isLocked ? (
              <span className="t-chip t-chip-done t-chip-sm">
                <Icon name="lock" size={18} strokeWidth={2.25} />
                Hồ sơ đã khoá
              </span>
            ) : (
              <span className="t-chip t-chip-green t-chip-sm">
                <Icon name="check" size={18} strokeWidth={2.25} />
                Đang hoạt động
              </span>
            )}
            <span className={`t-chip t-chip-sm ${p.userId ? 't-chip-green' : 't-chip-done'}`}>
              <Icon name="user" size={18} strokeWidth={2.25} />
              {p.userId ? `Có tài khoản${p.relationship ? ` · ${RELATIONSHIPS[p.relationship] || p.relationship}` : ''}` : 'Chưa có tài khoản'}
            </span>
            {(p.birthYear || p.gender) && (
              <span className="t-chip t-chip-done t-chip-sm">
                {[GENDERS[p.gender], p.birthYear && `${p.birthYear}${age > 0 ? ` · ${age} tuổi` : ''}`].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
        </div>
        <div className="t-pd-actions">
          {!p.isLocked && !p.userId && p.phone && can(user, 'RECEPTIONIST') && (
            <button type="button" className="t-btn t-btn-ghost" onClick={() => setDialog({ type: 'account' })}>
              <Icon name="userPlus" size={20} />
              Tạo / gắn tài khoản
            </button>
          )}
          {!p.isLocked && (
            <button type="button" className="t-btn t-btn-primary" onClick={() => setDialog({ type: 'edit' })}>
              <Icon name="edit" size={20} />
              Sửa thông tin
            </button>
          )}
        </div>
      </section>

      {p.isLocked && (
        <div role="note" className="t-iconrow" style={{ background: 'var(--surface-200)', border: '2px solid var(--line-strong)', borderRadius: 20, padding: '18px 22px' }}>
          <Icon name="lock" size={28} strokeWidth={1.75} />
          <div>
            <p className="t-legend" style={{ marginBottom: 4 }}>
              Hồ sơ này đã khoá
            </p>
            <p style={{ lineHeight: '26px', color: 'var(--ink-900)' }}>
              Không chọn được khi đặt lịch khám, không ghi nhận lượt khám mới, không sửa thông tin và không sửa phiếu kết quả. Lịch sử khám vẫn xem được.{' '}
              {isAdmin(user) ? (
                'Muốn dùng lại thì mở khoá ở danh sách Hồ sơ bệnh nhân (nút ⋮ ở cột Thao tác).'
              ) : (
                <>
                  Hồ sơ do Admin khoá, muốn dùng lại thì liên hệ <strong>Admin</strong> để mở khoá.
                </>
              )}
            </p>
          </div>
        </div>
      )}

      <div className="t-pd-grid">
        <section aria-labelledby="tt-tieude" className="t-panel" style={{ gap: 14 }}>
          <h2 id="tt-tieude" className="t-h2">
            Thông tin hồ sơ
          </h2>
          <dl className="t-dl t-pd-dl">
            {info.map(([label, value]) => (
              <div key={label} className="t-dl-row">
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="qr-tieude" className="t-panel t-pd-qr">
          <h2 id="qr-tieude" className="t-h2">
            Mã QR hồ sơ
          </h2>
          {p.userId ? (
            <>
              <RecordQr patientId={p.id} className="t-record-qr" />
            </>
          ) : (
            <p className="t-muted">Hồ sơ chưa gắn tài khoản website nên chưa có mã QR. Tạo hoặc gắn tài khoản trước để bệnh nhân xem hồ sơ trên điện thoại.</p>
          )}
        </section>
      </div>

      <section aria-labelledby="ls-tieude" className="t-panel">
        <h2 id="ls-tieude" className="t-h2">
          Lịch sử khám
        </h2>
        {data.records.length > 0 ? (
          <HistoryTable
            records={data.records}
            locked={p.isLocked}
            onView={(r) => setDialog({ type: 'view', record: r })}
            onPrint={(r) => setPrinting(r)}
            onEdit={p.isLocked || !can(user, 'DOCTOR') ? null : (r) => setDialog({ type: 'editRecord', record: r })}
          />
        ) : (
          <p className="t-text">Hồ sơ này chưa có lượt khám nào.</p>
        )}
        <p className="t-iconrow t-text" style={{ gap: 10 }}>
          <Icon name="lock" size={22} />
          Dữ liệu bệnh nhân, lượt khám và kết quả không bao giờ hiển thị công khai trên website.
        </p>
      </section>

      {dialog?.type === 'edit' && (
        <EditPatientDialog
          patient={p}
          onClose={() => setDialog(null)}
          onSaved={(patient) => {
            setData((d) => ({ ...d, patient }));
            setDialog(null);
            setNotice('Đã lưu thông tin hồ sơ.');
          }}
        />
      )}
      {dialog?.type === 'account' && (
        <LinkAccountDialog
          patient={p}
          onClose={() => setDialog(null)}
          onLinked={(patient, account) => {
            setData((d) => ({ ...d, patient }));
            setDialog(null);
            setNotice(accountNotice(account, patient.phone));
          }}
        />
      )}
      {printing && <PrintResult key={printing.id} record={printing} patient={p} onDone={() => setPrinting(null)} />}
      {dialog?.type === 'view' && (
        <ResultDialog
          record={dialog.record}
          patient={p}
          locked={p.isLocked}
          onClose={() => setDialog(null)}
          onEdit={can(user, 'DOCTOR') ? () => setDialog({ type: 'editRecord', record: dialog.record }) : null}
        />
      )}
      {dialog?.type === 'editRecord' && (
        <EditRecordDialog
          record={dialog.record}
          patient={p}
          onClose={() => setDialog(null)}
          onSaved={(rec) => {
            replaceRecord(rec);
            setDialog(null);
            setNotice(`Đã cập nhật phiếu kết quả khám cho phiếu khám ${rec.appointment?.ticketCode}. Bệnh nhân sẽ thấy nội dung mới trong tài khoản website.`);
          }}
        />
      )}
    </>
  );
}
