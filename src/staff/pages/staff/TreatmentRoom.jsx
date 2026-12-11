import { useEffect, useId, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { FieldError } from '../../components/fields.jsx';
import { NoticeDialog, Summary, TDialog } from '../../components/dialogs.jsx';
import { clock, kindLabels } from '../../components/visit/VisitSummary.jsx';
import { isAdmin, useSession } from '../../../shared/lib/session.jsx';

/** Trang của kỹ thuật viên: 5 chỗ điều trị, hàng chờ điều trị, báo cáo điều trị gửi bác sĩ. */
export default function TreatmentRoom() {
  useDocumentTitle('Điều trị');
  const { user } = useSession();
  // Kỹ thuật viên thao tác trên bệnh nhân bác sĩ giao cho mình (và lượt cũ chưa giao ai); Quản trị viên thao tác được tất cả
  const mine = (v) => isAdmin(user) || !v.technicianId || v.technicianId === user.id;
  const { data, loading, error, reload, setData } = useAsync(() => api.get('/staff/queue'), []);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [reportFor, setReportFor] = useState(null);
  const [undoTarget, setUndoTarget] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const t = setInterval(() => reload({ silent: true }), 10_000);
    return () => clearInterval(t);
  }, [reload]);

  const act = async (fn) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setActionError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Loading />;

  const freeSeats = data ? data.capacity - data.inRoomCount : 0;
  const waiting = (data?.treatmentWaiting || []).filter(mine);
  const now = Date.now();
  const minutesSince = (t) => (t ? Math.max(0, Math.floor((now - new Date(t).getTime()) / 60000)) : null);
  const seatPatient = (w) => act(async () => setData(await api.post(`/staff/treatment/${w.id}/seat`)));
  // Chỗ trống: server tự chọn người đầu hàng mới nhất (bỏ qua dòng hỏng, không trùng khi hai người cùng bấm)
  const inviteNext = () => act(async () => setData(await api.post('/staff/treatment/invite')));

  return (
    <>
      <div className="dk-headbar">
        <div>
          <h1 className="t-h1">Điều trị</h1>
        </div>
        {data && (
          <div className="dt-summary">
            <span>
              <b>{data.inRoomCount}</b>/{data.capacity} chỗ có người
            </span>
            <span>
              <b>{waiting.length}</b> người chờ
            </span>
          </div>
        )}
      </div>

      {notice && <NoticeDialog onClose={() => setNotice(null)}>{notice}</NoticeDialog>}
      <ErrorAlert error={error || (!reportFor && !undoTarget ? actionError : null)} />

      {data && (
        <>
          <section aria-labelledby="dt-ghe" className="t-card t-card-pad">
            <h2 id="dt-ghe" className="t-h2">
              Chỗ điều trị
            </h2>
            <ol className="dt-seats">
              {data.seats.map((s) => {
                if (s.empty) {
                  const firstEmpty = data.seats.find((x) => x.empty)?.seatNo === s.seatNo;
                  return (
                    <li key={s.seatNo} className="dt-seat empty">
                      <span className="dt-seat-no">{s.seatNo}</span>
                      <p className="dt-empty-text">Chỗ trống</p>
                      {firstEmpty && waiting.length > 0 && !data.autoInvite && (
                        <button type="button" className="t-btn t-btn-ghost dt-btn" disabled={busy} onClick={inviteNext}>
                          <Icon name="arrowRight" size={20} />
                          Mời {waiting[0].patient?.fullName}
                        </button>
                      )}
                    </li>
                  );
                }
                const mins = minutesSince(s.enteredAt);
                const own = mine(s);
                return (
                  <li key={s.seatNo} className="dt-seat" style={own ? undefined : { opacity: 0.55 }}>
                    <span className="dt-seat-no">{s.seatNo}</span>
                    <div className="dt-who">
                      <p className="dt-name">
                        {s.patient?.fullName}
                        {mins !== null && <span className="dt-mins">{mins} phút</span>}
                      </p>
                      <p className="dt-sub">
                        {s.ticketCode} · vào lúc {clock(s.enteredAt)} · KTV {s.technicianName || '—'}
                      </p>
                    </div>
                    <div className="dt-order">
                      <p className="dt-kinds">{kindLabels(s.treatmentKinds, s.treatmentOther) || '—'}</p>
                      {s.treatmentOrder && <p className="dt-note">{s.treatmentOrder}</p>}
                    </div>
                    {own && (
                      <div className="dt-acts">
                        <button type="button" className="t-btn t-btn-primary t-btn-bold dt-btn" onClick={() => setReportFor(s)}>
                          Báo cáo điều trị
                        </button>
                        <button type="button" className="t-btn t-btn-ghost t-btn-icon" aria-label={`Hoàn tác vào chỗ của ${s.patient?.fullName}`} title="Hoàn tác" onClick={() => setUndoTarget(s)}>
                          <Icon name="undo" size={20} strokeWidth={1.75} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          <section aria-labelledby="dt-cho" className="t-card t-card-pad">
            <div className="dk-sectionhead">
              <div className="t-titlerow">
                <h2 id="dt-cho" className="t-h2">
                  Hàng chờ điều trị
                </h2>
                <span className="t-count sand">{waiting.length} người</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={data.autoInvite}
                className="dt-switch"
                disabled={busy}
                onClick={() => act(async () => setData(await api.put('/staff/queue/auto-invite', { enabled: !data.autoInvite })))}
              >
                <span className="dt-switch-track" aria-hidden="true">
                  <span className="dt-switch-knob" />
                </span>
                Tự động mời khi có chỗ trống
              </button>
            </div>
            {waiting.length === 0 ? (
              <p className="t-dashed">Chưa có ai chờ điều trị.</p>
            ) : (
              <ol className="dt-seats">
                {waiting.map((w, i) => (
                  <li key={w.id} className="dt-seat waiting">
                    <span className={`dt-seat-no ${i === 0 ? 'next' : ''}`} aria-label={`Thứ tự ${i + 1}`}>
                      {i + 1}
                    </span>
                    <div className="dt-who">
                      <p className="dt-name">{w.patient?.fullName}</p>
                      <p className="dt-sub">
                        {w.ticketCode} · chỉ định lúc {clock(w.orderedAt)}
                        {w.doctorName ? ` · BS ${w.doctorName}` : ''} · KTV {w.technicianName || '—'}
                      </p>
                    </div>
                    <div className="dt-order">
                      <p className="dt-kinds">{kindLabels(w.treatmentKinds, w.treatmentOther) || '—'}</p>
                      {w.treatmentOrder && <p className="dt-note">{w.treatmentOrder}</p>}
                    </div>
                    <div className="dt-acts">
                      {freeSeats > 0 && (i > 0 || !data.autoInvite) && (
                        <button type="button" className="t-btn t-btn-ghost dt-btn" disabled={busy} onClick={() => seatPatient(w)}>
                          {i > 0 ? 'Mời trước' : 'Mời vào chỗ'}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      {reportFor && (
        <ReportDialog
          target={reportFor}
          onClose={() => setReportFor(null)}
          onSaved={(next) => {
            setData(next);
            setNotice(
              <>
                Đã lưu báo cáo điều trị của <span className="t-notice-name">{reportFor.patient?.fullName}</span> và gửi tới bác sĩ. Chỗ {reportFor.seatNo} đã trống.
              </>,
            );
            setReportFor(null);
          }}
        />
      )}

      {undoTarget && (
        <TDialog title="Hoàn tác vào chỗ?" width={560} alert onClose={() => setUndoTarget(null)}>
          <div className="t-dialog-body" style={{ gap: 20 }}>
            <Summary
              items={[
                ['Bệnh nhân', undoTarget.patient?.fullName],
                ['Mã phiếu khám', undoTarget.ticketCode],
                ['Vào chỗ lúc', clock(undoTarget.enteredAt), null, false],
              ]}
            />
            <p className="t-text">
              Bệnh nhân trở lại <strong className="t-strong">hàng chờ điều trị</strong>, đúng vị trí theo giờ chỉ định.
              {data?.autoInvite && ' Chỗ vừa trống tự động nhận người kế tiếp.'}
            </p>
            <ErrorAlert error={actionError} />
            <div className="t-actions" style={{ gap: 12 }}>
              <button
                type="button"
                className="t-btn t-btn-primary t-btn-bold"
                style={{ flex: '1 1 220px', minHeight: 48 }}
                disabled={busy}
                onClick={async () => {
                  const ok = await act(async () => setData(await api.post(`/staff/treatment/${undoTarget.id}/undo-seat`)));
                  if (ok) setUndoTarget(null);
                }}
              >
                Xác nhận hoàn tác
              </button>
              <button type="button" className="t-btn t-btn-ghost" style={{ minHeight: 48 }} onClick={() => setUndoTarget(null)}>
                Quay lại
              </button>
            </div>
          </div>
        </TDialog>
      )}
    </>
  );
}

// Mỗi mục báo cáo ứng với một kỹ thuật bác sĩ có thể chỉ định
const REPORT_ITEMS = [
  { key: 'acupuncture', kinds: ['CHAM_CUU'], label: 'Châm cứu', icon: 'needle' },
  { key: 'acupressure', kinds: ['XOA_BOP_BAM_HUYET'], label: 'Xoa bóp — bấm huyệt', icon: 'hand' },
  { key: 'physio', kinds: ['VAT_LY_TRI_LIEU'], label: 'Vật lý trị liệu', icon: 'physio' },
  { key: 'other', kinds: ['KHAC'], label: 'Khác', icon: 'leaf' },
];

/** Báo cáo điều trị: tích kỹ thuật đã làm và ghi chú từng kỹ thuật. Tích sẵn các kỹ thuật bác sĩ đã chỉ định. */
function ReportDialog({ target, onClose, onSaved }) {
  const uid = useId();
  const id = (k) => `${uid}-${k}`;
  const kinds = target.treatmentKinds || [];
  const [form, setForm] = useState({ acupuncture: '', acupressure: '', physio: '', other: '', note: '' });
  const [checked, setChecked] = useState(() => REPORT_ITEMS.filter((it) => it.kinds.some((k) => kinds.includes(k))).map((it) => it.key));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const val = (s) => (s.trim() ? s.trim() : null);
  const toggle = (k) => setChecked((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]));
  // Mỗi kỹ thuật đã tích phải ghi lại đã làm gì; không tích kỹ thuật nào thì chưa gửi được
  const missing = checked.filter((k) => !form[k].trim());
  const noneChecked = checked.length === 0;
  const invalid = noneChecked || missing.length > 0;

  const save = async () => {
    setTried(true);
    if (invalid || busy) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await api.post(`/staff/treatment/${target.id}/report`, {
          acupuncture: checked.includes('acupuncture') ? val(form.acupuncture) : null,
          acupressure: checked.includes('acupressure') ? val(form.acupressure) : null,
          physio: checked.includes('physio') ? val(form.physio) : null,
          other: checked.includes('other') ? val(form.other) : null,
          note: val(form.note),
        }),
      );
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <TDialog title="Báo cáo điều trị" subtitle={`${target.patient?.fullName} · Chỗ ${target.seatNo} · vào chỗ lúc ${clock(target.enteredAt)}`} width={820} onClose={onClose}>
      <form
        className="t-dialog-body bc-body"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            save();
          }
        }}
      >
        {/* Chỉ định của bác sĩ: chỉ đọc, đặt trên cùng để kỹ thuật viên đối chiếu */}
        <section className="bc-order" aria-labelledby={id('cd')}>
          <div className="bc-order-head">
            <h3 className="bc-order-title" id={id('cd')}>
              <Icon name="clipboard" size={20} />
              Chỉ định của bác sĩ
            </h3>
            {target.doctorName && <span className="bc-order-doctor">Bác sĩ {target.doctorName}</span>}
          </div>
          <div className="bc-order-kinds">
            {kinds.length > 0 ? (
              kinds.map((k) => (
                <span key={k} className="bc-pill">
                  {kindLabels([k], k === 'KHAC' ? target.treatmentOther : null)}
                </span>
              ))
            ) : (
              <span className="t-muted">Chưa có chỉ định</span>
            )}
          </div>
          {(target.prelimDiagnosis || target.treatmentOrder) && (
            <dl className="bc-dl">
              {target.prelimDiagnosis && (
                <div>
                  <dt>Chẩn đoán</dt>
                  <dd>{target.prelimDiagnosis}</dd>
                </div>
              )}
              {target.treatmentOrder && (
                <div>
                  <dt>Ghi chú của bác sĩ</dt>
                  <dd>{target.treatmentOrder}</dd>
                </div>
              )}
            </dl>
          )}
        </section>

        {/* Kỹ thuật đã làm: bấm ô để chọn, mỗi ô đã chọn có ô ghi lại đã làm gì */}
        <fieldset className="bc-kinds" aria-describedby={id('loi')}>
          <legend className="t-label">Kỹ thuật đã làm</legend>
          <div className="bc-tiles">
            {REPORT_ITEMS.map((it) => {
              const on = checked.includes(it.key);
              const ordered = it.kinds.some((k) => kinds.includes(k));
              return (
                <button key={it.key} type="button" role="checkbox" aria-checked={on} className={`bc-tile ${on ? 'on' : ''}`} onClick={() => toggle(it.key)}>
                  <span className={`t-check ${on ? 'on' : ''}`} aria-hidden="true">
                    {on && <Icon name="check" size={18} strokeWidth={3} />}
                  </span>
                  <Icon name={it.icon} size={24} className="bc-tile-icon" />
                  <span className="bc-tile-text">
                    <span className="bc-tile-label">{it.label}</span>
                    {ordered && <span className="bc-tile-tag">Bác sĩ chỉ định</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <FieldError id={id('loi')}>{tried && noneChecked ? 'Vui lòng chọn ít nhất một kỹ thuật đã làm.' : null}</FieldError>
        </fieldset>

        {checked.length > 0 && (
          <div className="bc-notes">
            {REPORT_ITEMS.filter((it) => checked.includes(it.key)).map((it) => {
              const err = tried && !form[it.key].trim();
              return (
                <div key={it.key} className="t-field">
                  <label htmlFor={id(it.key)} className="t-label">
                    {it.label}: đã làm gì <span className="t-req">*</span>
                  </label>
                  <textarea
                    id={id(it.key)}
                    rows={2}
                    className="t-textarea"
                    autoComplete="off"
                    value={form[it.key]}
                    onChange={set(it.key)}
                    aria-invalid={err ? 'true' : 'false'}
                    aria-describedby={id(`${it.key}-loi`)}
                  />
                  <FieldError id={id(`${it.key}-loi`)}>{err ? `Ghi lại đã làm gì khi ${it.label.toLowerCase()}.` : null}</FieldError>
                </div>
              );
            })}
          </div>
        )}

        <div className="t-field bc-note">
          <label htmlFor={id('note')} className="t-label">
            Ghi chú cho bác sĩ
          </label>
          <textarea id={id('note')} rows={2} className="t-textarea" autoComplete="off" value={form.note} onChange={set('note')} />
        </div>

        <ErrorAlert error={error} />
        <div className="bc-actions">
          <button type="button" className="t-btn t-btn-ghost" onClick={onClose}>
            Huỷ
          </button>
          <button type="submit" className="t-btn t-btn-primary t-btn-bold" disabled={busy}>
            <Icon name="check" strokeWidth={2.25} />
            Gửi báo cáo cho bác sĩ
          </button>
        </div>
      </form>
    </TDialog>
  );
}
