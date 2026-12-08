import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { GENDERS, RELATIONSHIPS } from '../../../shared/lib/format.js';
import { PatientFields, focusFirstError, patientBody, patientForm, validatePatient } from '../../../site/components/PatientFields.jsx';
import { TPicker } from '../fields.jsx';
import { smoothly } from '../smoothly.js';

/**
 * Cùng các ô bắt buộc như lúc đăng ký trên website: họ tên, số điện thoại, ngày sinh, giới tính, địa chỉ. Hồ sơ tạo tại quầy
 * là hồ sơ của tài khoản đứng tên số điện thoại đó nên số điện thoại luôn bắt buộc.
 */
function newPatientErrors(form) {
  const { relationship, ...rest } = validatePatient(form);
  return rest;
}

/** Form trống; quan hệ đặt sẵn Bản thân để ô số điện thoại là bắt buộc (không gửi lên, server tự xác định). */
const emptyForm = () => ({ ...patientForm(null), relationship: 'BAN_THAN' });

/** Quan hệ người nhà chọn được khi số điện thoại đã có tài khoản (trừ Bản thân). */
const FAMILY = Object.entries(RELATIONSHIPS).filter(([k]) => k !== 'BAN_THAN');

/** "0909111222" → "0909 111 222" cho tiếp tân đọc lại với bệnh nhân. */
const spacedPhone = (phone) => (phone || '').replace(/^(\d{4})(\d{3})(\d{3})$/, '$1 $2 $3');

const dobText = ({ day, month, year }) => `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;

/** Câu báo việc đã làm với tài khoản website sau khi tạo hồ sơ (account: CREATED hoặc LINKED). */
export function accountCreatedText(patient) {
  const phone = spacedPhone(patient.phone);
  if (patient.account === 'CREATED') {
    return `Đã tạo tài khoản website cho số ${phone}. Dặn bệnh nhân: vào website, đăng nhập bằng số điện thoại này để xem phiếu khám và kết quả khám.`;
  }
  if (patient.account === 'LINKED' && patient.relationship && patient.relationship !== 'BAN_THAN') {
    return `Đã thêm hồ sơ làm người nhà (${RELATIONSHIPS[patient.relationship]}) vào tài khoản của số ${phone}. Chủ tài khoản thấy phiếu khám và kết quả khám khi đăng nhập.`;
  }
  if (patient.account === 'LINKED') {
    return `Số ${phone} đã có tài khoản website nên hồ sơ thành hồ sơ chính chủ của tài khoản đó. Bệnh nhân thấy phiếu khám khi đăng nhập.`;
  }
  return null;
}

/**
 * Bước xác nhận, hiện thay cho form ngay trong hộp thoại đang mở (không mở thêm hộp thoại chồng lên): tiếp tân đọc lại
 * cho bệnh nhân nghe, nhất là số điện thoại, vì hồ sơ thuộc tài khoản của số đó và chủ số đó xem được kết quả khám.
 */
function ConfirmNewPatient({ idPrefix, body, family, pending, onConfirm, onBack }) {
  const headRef = useRef(null);
  // Vào bước xác nhận: đưa focus lên tiêu đề để trình đọc màn hình đọc từ đầu và khung cuộn về đầu hộp thoại
  useEffect(() => {
    headRef.current?.closest('.t-dialog-backdrop')?.scrollTo({ top: 0 });
    headRef.current?.focus({ preventScroll: true });
  }, []);
  const phone = spacedPhone(body.phone);
  const rows = [
    ['Ngày sinh', body.dobText],
    ['Giới tính', GENDERS[body.gender]],
    ['Địa chỉ', body.address],
  ];
  if (body.nationalId) rows.push(['Số CCCD', body.nationalId]);
  if (body.email) rows.push(['Email', body.email]);
  return (
    <section className="t-cf-step" aria-labelledby={`${idPrefix}-xn`}>
      <div className="a-modal-head">
        <span className="a-modal-icon">
          <Icon name="userPlus" size={28} strokeWidth={1.75} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h3 id={`${idPrefix}-xn`} ref={headRef} tabIndex={-1} className="t-h2" style={{ marginBottom: 4, outline: 'none' }}>
            Xác nhận thông tin hồ sơ
          </h3>
          <p className="t-text">Đọc lại cho bệnh nhân và hỏi đã đúng hết chưa.</p>
        </div>
      </div>
      <div className="t-cf">
        {/* Họ tên và số điện thoại đặt nổi bật: hồ sơ thuộc tài khoản của số này */}
        <div className="t-cf-who">
          <p className="t-cf-name">{body.fullName}</p>
          <p className="t-cf-phone">
            <Icon name="phone" size={20} strokeWidth={1.75} />
            {phone}
          </p>
        </div>
        <dl className="t-cf-list">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="t-tint-sand t-iconrow">
        <Icon name="info" size={22} strokeWidth={1.75} />
        <p className="t-text">
          {family ? (
            <>
              Thêm vào tài khoản website của <strong className="t-strong">{family.accountName}</strong> (số {phone}), làm{' '}
              {RELATIONSHIPS[family.relationship].toLowerCase()} của chủ tài khoản.
            </>
          ) : (
            <>
              Tạo tài khoản website cho số <strong className="t-strong">{phone}</strong>.
            </>
          )}
        </p>
      </div>
      <div className="t-actions" style={{ paddingTop: 4 }}>
        <button type="button" className="t-btn t-btn-primary" style={{ flex: '1 1 240px' }} disabled={pending} onClick={onConfirm}>
          <Icon name="check" strokeWidth={1.75} />
          {pending ? 'Đang tạo hồ sơ…' : 'Đúng, tạo hồ sơ'}
        </button>
        <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 28px' }} disabled={pending} onClick={onBack}>
          <Icon name="chevronLeft" strokeWidth={1.75} />
          Sửa lại
        </button>
      </div>
    </section>
  );
}

/**
 * Biểu mẫu hồ sơ mới. Tạo hồ sơ là tạo luôn tài khoản website cho số điện thoại của bệnh nhân. Số đã có tài khoản thì
 * tiếp tân chọn quan hệ để thêm hồ sơ làm người nhà của tài khoản đó. Hồ sơ trả về cho onCreated có thêm `account`:
 * CREATED hoặc LINKED.
 */
export function NewPatientFields({ idPrefix, onCreated, onCancel, submitLabel, onPickExisting, intro }) {
  const [form, setFormRaw] = useState(emptyForm);
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Số đã có tài khoản: { accountName, relationship } để thêm làm người nhà
  const [family, setFamily] = useState(null);
  const [dup, setDup] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  // Bấm Sửa lại: khi form hiện lại thì đưa focus về nút tạo hồ sơ
  const backToForm = useRef(false);
  useEffect(() => {
    if (confirming || !backToForm.current) return;
    backToForm.current = false;
    document.querySelector(`#${idPrefix}-form button[type="submit"]`)?.focus({ preventScroll: true });
  }, [confirming, idPrefix]);
  const scope = `#${idPrefix}-form`;
  const server = error?.fields || {};
  const errors = { ...server, ward: server.address, ...(tried ? newPatientErrors(form) : {}) };

  const setForm = (update) => {
    setFormRaw((f) => {
      const next = typeof update === 'function' ? update(f) : update;
      // Đổi số điện thoại thì bỏ cảnh báo của số cũ
      if (next.phone !== f.phone) {
        setFamily(null);
        setDup(null);
      }
      return next;
    });
  };

  const body = () => {
    const { relationship, ...rest } = patientBody(form);
    return rest;
  };

  // Bấm Tạo hồ sơ: đủ thông tin thì mở hộp xác nhận, bệnh nhân xác nhận rồi mới gửi
  const submit = () => {
    setTried(true);
    if (Object.keys(newPatientErrors(form)).length) {
      focusFirstError(scope);
      return;
    }
    setError(null);
    smoothly(() => setConfirming(true));
  };

  const create = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await api.post('/staff/patients', { ...body(), ...(family && { relationship: family.relationship }) });
      onCreated({ ...res.patient, account: res.account });
    } catch (err) {
      smoothly(() => setConfirming(false));
      if (err.code === 'PHONE_HAS_ACCOUNT') setFamily({ accountName: err.data.accountName, relationship: 'CON' });
      else if (err.code === 'DUPLICATE_PHONE') setDup(err.data.duplicates[0]);
      else {
        setError(err);
        focusFirstError(scope);
      }
    } finally {
      setPending(false);
    }
  };

  const shown = body();

  // Bước xác nhận thay chỗ form; trạng thái form vẫn giữ trong component này nên Sửa lại quay về đúng như đã nhập
  if (confirming) {
    return (
      <ConfirmNewPatient
        idPrefix={idPrefix}
        body={{ ...shown, dobText: dobText(form.dob) }}
        family={family}
        pending={pending}
        onConfirm={create}
        onBack={() => {
          backToForm.current = true;
          smoothly(() => setConfirming(false));
        }}
      />
    );
  }

  return (
    <form
      id={`${idPrefix}-form`}
      className="a-vars"
      style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {intro}
      <PatientFields id={idPrefix} form={form} setForm={setForm} errors={errors} />
      {family && (
        <div role="alert" className="t-tint-gold" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p className="t-text">
            Số {spacedPhone(shown.phone)} đã có tài khoản website của <strong className="t-strong">{family.accountName}</strong>. Nếu đúng là số của người nhà,
            hồ sơ sẽ được thêm vào tài khoản đó. Nếu không, sửa lại số điện thoại.
          </p>
          <div className="t-field" style={{ maxWidth: 360 }}>
            <label htmlFor={`${idPrefix}-qh`} className="t-label">
              Bệnh nhân là gì của {family.accountName}
            </label>
            <TPicker
              id={`${idPrefix}-qh`}
              value={family.relationship}
              onChange={(relationship) => setFamily((f) => ({ ...f, relationship }))}
              items={FAMILY.map(([value, label]) => ({ value, label }))}
            />
          </div>
        </div>
      )}
      {dup && (
        <div role="alert" className="t-tint-gold" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
          <p className="t-text" style={{ flex: '1 1 300px' }}>
            Số điện thoại này đã có hồ sơ: <strong className="t-strong">{dup.fullName}</strong>, mã <strong className="t-strong">{dup.patientCode}</strong>.{' '}
            {dup.isLocked ? 'Hồ sơ này đã khoá, hãy liên hệ Admin để mở khoá, không tạo hồ sơ mới.' : 'Mỗi số điện thoại chỉ có một hồ sơ, hãy mở hồ sơ đã có.'}
          </p>
          {onPickExisting && !dup.isLocked && (
            <button type="button" className="t-btn t-btn-ghost" onClick={() => onPickExisting(dup)}>
              Chọn hồ sơ này
            </button>
          )}
        </div>
      )}
      <ErrorAlert error={error} />
      <div className="t-actions" style={{ paddingTop: 4 }}>
        <button type="submit" className="t-btn t-btn-primary" style={{ flex: '1 1 240px' }} disabled={pending}>
          <Icon name="plus" strokeWidth={1.75} />
          {family ? 'Thêm làm người nhà' : submitLabel}
        </button>
        <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 28px' }} onClick={onCancel}>
          Huỷ
        </button>
      </div>
    </form>
  );
}
