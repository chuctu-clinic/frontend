import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert } from '../../../shared/ui/ui.jsx';
import { api, qs } from '../../../shared/lib/api.js';
import { fmtDate, fmtTime, shortTime, todayVN } from '../../../shared/lib/format.js';
import { useSession } from '../../../shared/lib/session.jsx';
import { TDialog } from '../dialogs.jsx';
import { RECEIVING_CLOSED, isReceivingNow, nowMinutesVN, minutesOf, longDay, patientLine } from './time.js';
import { DayCards, SlotChoices } from './RescheduleDialog.jsx';
import { NewPatientFields } from './NewPatientFields.jsx';
import { TPicker } from '../fields.jsx';

/** Tìm hồ sơ có sẵn theo họ tên, số điện thoại hoặc mã bệnh nhân. Hồ sơ đã khoá vẫn hiện (không chọn được) để tiếp tân biết mà không tạo trùng. */
function usePatientSearch(q) {
  const [state, setState] = useState({ items: null, loading: false });
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      setState({ items: null, loading: false });
      return undefined;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      api
        .get(`/staff/patients${qs({ q: text, limit: 6 })}`)
        .then((d) => alive && setState({ items: d.items, loading: false }))
        .catch(() => alive && setState({ items: [], loading: false }));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return state;
}

/**
 * Đổi nội dung hộp thoại một cách mượt: khung hộp thoại co giãn theo chiều cao mới, nội dung mờ dần (View Transitions,
 * staff.css). Trình duyệt không hỗ trợ hoặc người dùng bật giảm chuyển động thì đổi ngay.
 */
function smoothly(update) {
  const dialog = document.querySelector('.t-dialog[aria-modal="true"]');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!dialog || !document.startViewTransition || reduce) {
    update();
    return;
  }
  const root = document.documentElement;
  dialog.classList.add('t-vt');
  root.classList.add('t-vt-active');
  document.startViewTransition(() => flushSync(update)).finished.finally(() => {
    dialog.classList.remove('t-vt');
    root.classList.remove('t-vt-active');
  });
}

/**
 * Khung co giãn chiều cao theo nội dung bên trong (kết quả tìm hồ sơ), để hộp thoại không giật khi kết quả hiện ra hay
 * biến mất. Đang co giãn thì cắt phần tràn, xong thì bỏ để viền focus của nút không bị cắt.
 */
function SmoothHeight({ children }) {
  const inner = useRef(null);
  const [height, setHeight] = useState(0);
  const [moving, setMoving] = useState(false);
  useLayoutEffect(() => {
    const el = inner.current;
    setHeight(el.offsetHeight);
    const ro = new ResizeObserver(() => {
      setHeight((h) => {
        const next = el.offsetHeight;
        if (next !== h && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setMoving(true);
        return next;
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`t-grow ${moving ? 'moving' : ''}`} style={{ height }} onTransitionEnd={(e) => e.target === e.currentTarget && setMoving(false)}>
      <div ref={inner} style={{ display: 'flow-root' }}>
        {children}
      </div>
    </div>
  );
}

/** Tìm hồ sơ có sẵn hoặc tạo hồ sơ mới; onChoose(hồ sơ, vừaTạo). Dùng chung cho tiếp nhận tại quầy và đặt lịch hẹn trước. */
function PatientPicker({ idPrefix, createLabel, onChoose }) {
  const [q, setQ] = useState('');
  const [creating, setCreatingNow] = useState(false);
  const setCreating = (value) => smoothly(() => setCreatingNow(value));
  const search = usePatientSearch(q);
  // Đang tạo hồ sơ mới thì chỉ hiện form tạo hồ sơ; Huỷ thì quay về ô tìm hồ sơ
  if (creating) {
    return (
      <NewPatientFields
        idPrefix={idPrefix}
        submitLabel={createLabel}
        intro={<p className="t-strong">Hồ sơ mới — mã bệnh nhân được cấp tự động</p>}
        onCreated={(p) => onChoose(p, true)}
        onPickExisting={(p) => onChoose(p, false)}
        onCancel={() => setCreating(false)}
      />
    );
  }
  return (
    <>
      <div>
        <div className="t-field">
          <label htmlFor={`${idPrefix}-tim`} className="t-label">
            Tìm hồ sơ theo họ tên, số điện thoại hoặc mã bệnh nhân
          </label>
          <div className="t-search">
            <Icon name="search" size={22} />
            <input id={`${idPrefix}-tim`} type="search" className="t-input t-input-tall" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <SmoothHeight>
          {search.items?.length > 0 && (
            <div className="t-results" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {search.items.map((p) =>
                p.isLocked ? (
                  <button key={p.id} type="button" className="t-pick locked" disabled aria-describedby={`${idPrefix}-khoa-${p.id}`}>
                    <span className="t-pick-main">
                      <span>{p.fullName}</span>
                      <span>{patientLine(p)}</span>
                      <span id={`${idPrefix}-khoa-${p.id}`} className="t-pick-lock">
                        Hồ sơ đã khoá, không đặt lịch được. Liên hệ Admin để mở khoá, không tạo hồ sơ mới.
                      </span>
                    </span>
                    <span className="t-pick-go locked">
                      <Icon name="lock" size={20} />
                      Đã khoá
                    </span>
                  </button>
                ) : (
                  <button key={p.id} type="button" className="t-pick" onClick={() => onChoose(p, false)}>
                    <span className="t-pick-main">
                      <span>{p.fullName}</span>
                      <span>{patientLine(p)}</span>
                    </span>
                    <span className="t-pick-go">
                      Chọn
                      <Icon name="chevronRight" size={22} />
                    </span>
                  </button>
                ),
              )}
            </div>
          )}
          {search.items?.length === 0 && !search.loading && (
            <div role="status" className="t-tint-gold t-results">
              <p className="t-text">
                <strong className="t-strong">Chưa có hồ sơ nào khớp.</strong> Nếu bệnh nhân đến lần đầu, bấm tạo hồ sơ mới ở bên dưới.
              </p>
            </div>
          )}
        </SmoothHeight>
      </div>
      <div className="t-or" aria-hidden="true">
        <span>hoặc</span>
      </div>
      <button type="button" className="t-newpt" onClick={() => setCreating(true)}>
        <span className="t-newpt-icon">
          <Icon name="userPlus" size={26} strokeWidth={1.75} />
        </span>
        <span className="t-newpt-main">
          <span className="t-newpt-title">Bệnh nhân đến lần đầu — tạo hồ sơ mới</span>
          <span className="t-newpt-desc">Chỉ cần họ tên, năm sinh và số điện thoại.</span>
        </span>
        <Icon name="chevronRight" size={22} />
      </button>
    </>
  );
}

/** Thẻ bệnh nhân đã chọn, kèm nút đổi bệnh nhân. */
function ChosenPatient({ patient, isNew, onChange }) {
  return (
    <div className="t-chosen">
      <Icon name="user" size={32} strokeWidth={1.75} />
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <p className="t-chosen-name">{patient.fullName}</p>
        <p className="t-text">{patientLine(patient)}</p>
        {isNew && (
          <p className="t-text" style={{ marginTop: 2, fontWeight: 600, color: 'var(--green-700)' }}>
            Hồ sơ vừa tạo xong
          </p>
        )}
        {isNew && patient.userId && (
          <p className="t-text" style={{ marginTop: 2 }}>
            Số điện thoại này đã có tài khoản website nên hồ sơ được nối vào tài khoản đó. Bệnh nhân sẽ thấy phiếu khám khi đăng nhập.
          </p>
        )}
      </div>
      <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 20px' }} onClick={onChange}>
        Đổi bệnh nhân
      </button>
    </div>
  );
}

/** Thông báo check-in xong, dùng chung cho tiếp nhận tại quầy và nút Check-in ngay. */
function checkedInNotice(patient, ticket) {
  return (
    <>
      Đã check-in <span className="t-notice-name">{patient.fullName}</span> lúc {fmtTime(new Date()).replace(/^0/, '')} với phiếu khám {ticket.ticketCode}.
    </>
  );
}

/**
 * Thêm lịch khám: chọn cách tiếp nhận rồi
 * - tại quầy (bệnh nhân đang có mặt): chọn hoặc tạo hồ sơ, nội dung khám, tạo phiếu hôm nay và check-in ngay;
 * - trực tuyến (đặt lịch hẹn trước, UC.7.5): 1. chọn hoặc tạo hồ sơ, 2. chọn nội dung, ngày, giờ, 3. phiếu khám.
 * `patient` có sẵn thì vào thẳng bước 2 của đặt lịch hẹn trước.
 */
export function AddAppointmentDialog({ patient: initialPatient, onClose, onBooked }) {
  const { meta } = useSession();
  const maxDays = meta?.counterMaxDays ?? 7;
  const services = meta?.serviceTypes || [];
  const [step, setStep] = useState(initialPatient ? 'lich' : 'chon');
  const [patient, setPatient] = useState(initialPatient || null);
  const [isNew, setIsNew] = useState(false);
  const [service, setService] = useState('');
  const [date, setDate] = useState(todayVN());
  const [start, setStart] = useState('');
  const [ticket, setTicket] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const receiving = isReceivingNow();

  useEffect(() => {
    if (!service && services.length) setService(services.find((s) => s.value === 'CHUA_RO')?.value || services[0].value);
  }, [services, service]);

  const choose = (p, fresh = false) => {
    setPatient(p);
    setIsNew(fresh);
    setStart('');
    setStep('lich');
  };

  /** Chọn cách tiếp nhận (hoặc quay lại màn hình chọn): bắt đầu lại từ chọn bệnh nhân. */
  const goTo = (next) => {
    setPatient(null);
    setIsNew(false);
    setError(null);
    setStep(next);
  };

  /** Tiếp nhận tại quầy: server tự chọn khung giờ hôm nay rồi check-in; lỗi thì giữ bệnh nhân đã chọn để bấm lại. */
  const walkIn = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await api.post('/staff/appointments/walk-in', { patientId: patient.id, serviceType: service });
      onBooked(checkedInNotice(patient, res.appointment), res.appointment, true);
    } catch (err) {
      setError(err);
      setPending(false);
    }
  };

  const book = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await api.post('/staff/appointments', { patientId: patient.id, serviceType: service, slotDate: date, slotStart: start });
      setTicket(res.appointment);
      setStep('ve');
      onBooked(null, res.appointment);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  };

  const running = ticket && ticket.slotDate === todayVN() && minutesOf(ticket.slotStart) <= nowMinutesVN();
  const stepText = {
    chon: 'Chọn cách tiếp nhận',
    quay: 'Tiếp nhận tại quầy · tạo phiếu và check-in',
    bn: 'Bước 1 / 2 · Chọn bệnh nhân',
    lich: 'Bước 2 / 2 · Chọn ngày và giờ khám',
    ve: 'Hoàn tất · Phiếu khám',
  }[step];
  const backButton = !initialPatient && (
    <button type="button" className="t-back" onClick={() => goTo('chon')}>
      <Icon name="chevronLeft" size={20} />
      Chọn cách tiếp nhận khác
    </button>
  );
  const serviceLabel = services.find((s) => s.value === service)?.label;

  return (
    <TDialog title="Thêm lịch khám" subtitle={stepText} width={780} onClose={onClose}>
      {step === 'chon' && (
        <div className="t-dialog-body">
          <div className="t-modes">
            <button type="button" className="t-mode" disabled={!receiving} aria-describedby={receiving ? undefined : 'tl-dong'} onClick={() => goTo('quay')}>
              <Icon name="user" size={30} strokeWidth={1.75} />
              <span className="t-mode-title">Tiếp nhận tại quầy</span>
              <span className="t-mode-desc">Bệnh nhân đang có mặt: tạo phiếu hôm nay và check-in ngay.</span>
              {!receiving && (
                <span id="tl-dong" className="t-mode-lock">
                  {RECEIVING_CLOSED}.
                </span>
              )}
            </button>
            <button type="button" className="t-mode" onClick={() => goTo('bn')}>
              <Icon name="calendarPlus" size={30} strokeWidth={1.75} />
              <span className="t-mode-title">Tiếp nhận trực tuyến</span>
              <span className="t-mode-desc">Đặt lịch hẹn trước cho ngày giờ khác (tối đa {maxDays} ngày).</span>
            </button>
          </div>
        </div>
      )}

      {step === 'quay' && (
        <div className="t-dialog-body" style={{ gap: 26 }}>
          {patient ? (
            <>
              <ChosenPatient patient={patient} isNew={isNew} onChange={() => setPatient(null)} />
              <div className="t-field" style={{ gap: 10 }}>
                <label htmlFor="tq-dv" className="t-label">
                  Khám về việc gì? <span className="t-req">*</span>
                </label>
                <TPicker id="tq-dv" value={service} onChange={setService} items={services} />
              </div>
              <ErrorAlert error={error} />
              <div className="t-actions">
                <button type="button" className="t-btn t-btn-primary t-btn-bold" style={{ flex: '1 1 260px' }} disabled={pending} onClick={walkIn}>
                  <Icon name="check" strokeWidth={2.25} />
                  Tạo phiếu và check-in
                </button>
                <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
                  Huỷ
                </button>
              </div>
            </>
          ) : (
            <>
              <PatientPicker
                idPrefix="tq"
                createLabel="Tạo hồ sơ"
                onChoose={(p, fresh) => {
                  setPatient(p);
                  setIsNew(fresh);
                  setError(null);
                }}
              />
              {backButton}
            </>
          )}
        </div>
      )}

      {step === 'bn' && (
        <div className="t-dialog-body">
          <PatientPicker idPrefix="tl" createLabel="Tạo hồ sơ và tiếp tục" onChoose={choose} />
          {backButton}
        </div>
      )}

      {step === 'lich' && patient && (
        <div className="t-dialog-body" style={{ gap: 26 }}>
          <ChosenPatient
            patient={patient}
            isNew={isNew}
            onChange={() => {
              setPatient(null);
              setStep('bn');
            }}
          />
          <div className="t-field" style={{ gap: 10 }}>
            <label htmlFor="tl-dv" className="t-label">
              Khám về việc gì? <span className="t-req">*</span>
            </label>
            <TPicker id="tl-dv" value={service} onChange={setService} items={services} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="t-label">
              Ngày khám <span className="t-req">*</span>
            </span>
            <DayCards
              label="Chọn ngày khám"
              value={date}
              maxDays={maxDays}
              onChange={(d) => {
                setDate(d);
                setStart('');
              }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="t-label">
              Giờ khám dự kiến <span className="t-req">*</span>
            </span>
            <SlotChoices date={date} value={start} onChange={setStart} />
            <p className="t-text" style={{ color: 'var(--gold-700)', fontWeight: 600 }}>
              Phòng khám nhận bệnh 8:00 – 16:30. Mỗi khung giờ tính cả tiếng (10:00 là từ 10:00 đến 11:00), khung đang diễn ra vẫn đặt được. Khung đã hết giờ trong hôm nay và
              khung đã đủ 6 phiếu đặt trước hiện màu xám. Đặt hộ được từ hôm nay đến {maxDays} ngày sau.
            </p>
          </div>
          <ErrorAlert error={error} />
          <div className="t-actions">
            <button type="button" className="t-btn t-btn-primary t-btn-bold" style={{ flex: '1 1 260px' }} aria-disabled={!start} disabled={pending} onClick={() => start && book()}>
              <Icon name="check" strokeWidth={2.25} />
              {start ? 'Đặt lịch hộ' : 'Chọn giờ khám để đặt lịch'}
            </button>
            <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
              Huỷ
            </button>
          </div>
        </div>
      )}

      {step === 've' && ticket && (
        <div className="t-dialog-body">
          <div role="status" className="t-iconrow" style={{ color: 'var(--green-700)' }}>
            <Icon name="checkCircle" size={34} />
            <p style={{ fontSize: 18, fontWeight: 700, color: 'var(--green-700)' }}>
              Đã đặt lịch hộ cho <span className="t-strong">{patient.fullName}</span>
            </p>
          </div>
          <div className="t-ticket">
            <div className="t-ticket-top">
              <p>Mã phiếu khám</p>
              <p className="t-ticket-code">{ticket.ticketCode}</p>
            </div>
            <div className="t-ticket-grid">
              <div>
                <p>Bệnh nhân</p>
                <p className="t-v2">{patient.fullName}</p>
                <p className="t-text">{patientLine(patient)}</p>
              </div>
              <div>
                <p>Giờ khám dự kiến</p>
                <p className="t-v2">{shortTime(ticket.slotStart)}</p>
                <p className="t-text">{longDay(ticket.slotDate)}</p>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <p>Khám về việc</p>
                <p className="t-v2">{ticket.serviceLabel || serviceLabel}</p>
              </div>
            </div>
          </div>
          <p className="t-text">
            {running
              ? 'Khung giờ đang diễn ra nên đây là lượt đến trực tiếp: không tính vào 6 phiếu đặt trước, xếp vào nhóm thường.'
              : 'Đây là phiếu đặt trước: chiếm 1 trong 6 chỗ đặt trước của khung giờ này, được ưu tiên nếu check-in trước khi hết khung.'}
          </p>
          <p className="t-text">
            Đưa phiếu khám hoặc đọc mã phiếu khám cho bệnh nhân.{' '}
            {ticket.slotDate !== todayVN()
              ? `Phiếu khám sẽ hiện trong lịch ngày ${fmtDate(ticket.slotDate)}.`
              : isReceivingNow()
                ? 'Bệnh nhân đang có mặt thì check-in ngay.'
                : `${RECEIVING_CLOSED}.`}
          </p>
          <ErrorAlert error={error} />
          <div className="t-actions">
            {ticket.slotDate === todayVN() && isReceivingNow() && (
              <button
                type="button"
                className="t-btn t-btn-primary t-btn-grow"
                disabled={pending}
                onClick={async () => {
                  setPending(true);
                  try {
                    await api.post(`/staff/appointments/${ticket.id}/checkin`);
                    onBooked(checkedInNotice(patient, ticket), ticket, true);
                  } catch (err) {
                    setError(err);
                    setPending(false);
                  }
                }}
              >
                <Icon name="check" strokeWidth={2.25} />
                Check-in ngay
              </button>
            )}
            <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
              Xong
            </button>
          </div>
        </div>
      )}
    </TDialog>
  );
}
