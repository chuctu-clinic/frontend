import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api, qs } from '../../../shared/lib/api.js';
import { addDays, fmtDate, fmtTime, shortTime, todayVN, weekday } from '../../../shared/lib/format.js';
import { useAsync, useDismiss, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { MonthGrid } from '../../components/MonthGrid.jsx';
import { NoticeDialog } from '../../components/dialogs.jsx';
import { Pager } from '../../components/Pager.jsx';
import { AddAppointmentDialog } from '../../components/appointments/AddAppointmentDialog.jsx';
import { CancelDialog, CheckinDialog, UndoCheckinDialog } from '../../components/appointments/StatusDialogs.jsx';
import { RescheduleDialog } from '../../components/appointments/RescheduleDialog.jsx';
import { StatusChip, stateNote, RowMenu } from './scheduleParts.jsx';
import { sortSchedule, SORT_NEWEST, SORT_TIME } from '../../lib/scheduleSort.js';
import { isTicketCode, movedNote, scanAction } from '../../lib/scan.js';

const PER_PAGE = 10;

const SORTS = [
  [SORT_NEWEST, 'Mới nhất'],
  [SORT_TIME, 'Theo giờ khám'],
];

const FILTERS = [
  ['all', 'Tất cả'],
  ['BOOKED', 'Chưa đến'],
  ['CHECKED_IN', 'Đã check-in'],
  ['IN_PROGRESS', 'Đang khám, điều trị'],
  ['COMPLETED', 'Đã hoàn thành'],
  ['CANCELLED', 'Đã huỷ'],
];

export const clock = (value) => fmtTime(value).replace(/^0/, '');

export const minutesOf = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Bỏ dấu, chữ thường, chỉ giữ chữ và số để tìm kiếm. */
const norm = (t) =>
  String(t || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');

/** Lịch trong ngày: lọc trạng thái, tra cứu, check-in, đổi giờ, huỷ, hoàn tác check-in (mời vào khám ở trang Hàng đợi) (UC.7.1 – UC.7.7). */
export default function DailySchedule() {
  useDocumentTitle('Lịch trong ngày');
  const [params, setParams] = useSearchParams();
  const today = todayVN();
  const date = params.get('ngay') || today;
  const isToday = date === today;
  const isPast = date < today;
  // ?loc=<trạng thái>: mở sẵn bộ lọc (bấm từ ô số liệu ở Tổng quan)
  const [filter, setFilter] = useState(() => (FILTERS.some(([k]) => k === params.get('loc')) ? params.get('loc') : 'all'));
  const [sort, setSort] = useState(SORT_NEWEST);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [lookupMsg, setLookupMsg] = useState(null);
  const [calOpen, setCalOpen] = useState(false);
  const [marked, setMarked] = useState(() => new Set());
  const lookupRef = useRef(null);
  const calRef = useDismiss(calOpen, () => setCalOpen(false));

  const { data, loading, error: loadError, reload } = useAsync(() => api.get(`/staff/appointments${qs({ date })}`), [date]);

  // Mở sẵn hộp thoại Thêm lịch khám: ?them=1, hoặc ?dat=<mã hồ sơ> để vào thẳng bước chọn giờ
  useEffect(() => {
    const pid = params.get('dat');
    if (params.get('them')) setDialog({ type: 'add' });
    else if (pid) {
      api
        .get(`/staff/patients/${pid}`)
        .then((d) => setDialog({ type: 'add', patient: d.patient }))
        .catch(setError);
    } else return;
    const next = new URLSearchParams(params);
    next.delete('them');
    next.delete('dat');
    setParams(next, { replace: true });
  }, [params, setParams]);

  // Mở từ ô số liệu ở Tổng quan (?loc=): cuộn tới bảng đã lọc sẵn, một lần khi dữ liệu đã hiện
  const scrolledToFilter = useRef(false);
  useEffect(() => {
    if (scrolledToFilter.current || !data || !params.get('loc')) return;
    scrolledToFilter.current = true;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => document.getElementById('lt-ketqua')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }));
  }, [data, params]);

  const goDate = (d) => {
    setParams(d === today ? {} : { ngay: d });
    setCalOpen(false);
    setNotice(null);
    setQ('');
    setLookupMsg(null);
    setPage(1);
    setMenu(null);
  };

  // Máy quét mã vạch gõ thẳng vào ô tra cứu: đóng hộp check-in mở từ lần quét thì đưa con trỏ về ô đó,
  // chọn sẵn chữ cũ để lần quét sau thay thế. Hộp mở từ menu trong bảng thì không kéo trang lên đầu.
  const scanDialogOpen = useRef(false);
  useEffect(() => {
    if (dialog?.fromScan) scanDialogOpen.current = true;
    else if (!dialog && scanDialogOpen.current) {
      scanDialogOpen.current = false;
      lookupRef.current?.focus();
      lookupRef.current?.select();
    }
  }, [dialog]);
  const scanning = useRef(false);

  const onMonth = useCallback((ym) => {
    api
      .get(`/staff/appointments/dates${qs({ month: ym })}`)
      .then((d) => setMarked((s) => new Set([...s, ...d.dates])))
      .catch(() => {});
  }, []);

  const all = data?.items || [];
  const active = all.filter((a) => a.status !== 'CANCELLED');
  const count = (s) => all.filter((a) => a.status === s).length;
  const qn = norm(q);
  const rows = useMemo(() => {
    // Lọc trạng thái và sắp xếp (nhóm trạng thái, đã huỷ cuối cùng) nằm trong sortSchedule
    const list = sortSchedule(all, { filter, sort });
    return qn ? list.filter((a) => norm(`${a.ticketCode}${a.patient?.fullName}${a.patient?.patientCode}${a.patient?.phone}`).includes(qn)) : list;
  }, [all, filter, sort, qn]);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PER_PAGE, current * PER_PAGE);
  const withNo = filter === 'CHECKED_IN';

  const showResults = () => document.getElementById('lt-ketqua')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const lookup = async () => {
    const text = q.trim();
    setLookupMsg(null);
    if (!text) {
      setLookupMsg('Nhập mã phiếu khám, tên, mã bệnh nhân hoặc số điện thoại để tra cứu.');
      document.getElementById('lt-ma')?.focus();
      return;
    }
    // Mã phiếu đầy đủ (thường do máy quét gõ vào): tra ngay, trước khi xét bảng đang lọc
    if (isTicketCode(text)) return scan(text.trim().toUpperCase());
    // Danh sách đã lọc ngay khi gõ: có kết quả thì chỉ cần đưa người dùng tới bảng
    if (rows.length > 0) return showResults();
    // Có trong ngày nhưng bị bộ lọc trạng thái che: chuyển về Tất cả
    const hidden = all.find((a) => norm(`${a.ticketCode}${a.patient?.fullName}${a.patient?.patientCode}${a.patient?.phone}`).includes(qn));
    if (hidden) {
      setFilter('all');
      setPage(1);
      return showResults();
    }
    // Không có trong ngày đang xem: tra mã phiếu ở mọi ngày rồi chuyển sang ngày đó
    if (!/^CT-PK-/i.test(text)) {
      setLookupMsg(`Ngày đang xem không có lịch khám nào khớp với “${text}”. Tìm theo tên hay số điện thoại chỉ áp dụng cho ngày đang xem; nhập đủ mã phiếu khám (dạng CT-PK-…) để tìm ở mọi ngày.`);
      return;
    }
    try {
      const res = await api.get(`/staff/appointments/lookup${qs({ code: text.toUpperCase() })}`);
      const found = res.appointment;
      if (!found) {
        setLookupMsg(`Không tìm thấy phiếu khám mã “${text}”. Kiểm tra lại mã trên phiếu của bệnh nhân.`);
        return;
      }
      setParams(found.slotDate === today ? {} : { ngay: found.slotDate });
      setFilter('all');
      setPage(1);
      setLookupMsg(found.slotDate === date ? null : `Phiếu ${found.ticketCode} thuộc ngày ${fmtDate(found.slotDate)}, đã chuyển sang ngày đó.`);
      showResults();
    } catch (err) {
      setError(err);
    }
  };

  const scan = async (code) => {
    // Máy quét đọc trùng hoặc quét dồn khi lượt trước chưa có kết quả: bỏ qua, chọn sẵn chữ để lần sau thay thế
    lookupRef.current?.select();
    if (scanning.current) return;
    scanning.current = true;
    setError(null);
    try {
      const found = (await api.get(`/staff/appointments/lookup${qs({ code })}`)).appointment;
      if (!found) {
        setLookupMsg(`Không tìm thấy phiếu khám mã “${code}”. Kiểm tra lại mã trên phiếu của bệnh nhân.`);
        lookupRef.current?.select();
        return;
      }
      if (found.slotDate !== date) setParams(found.slotDate === today ? {} : { ngay: found.slotDate });
      setFilter('all');
      setPage(1);
      const action = scanAction(found, today);
      if (action.kind === 'checkin') {
        setQ('');
        setDialog({ type: 'checkin', appt: found, fromScan: true });
        return;
      }
      // Báo kèm việc đã chuyển ngày (nếu có) và đưa người dùng tới dòng của phiếu trong bảng; con trỏ vẫn ở ô tra cứu
      setLookupMsg(action.text + movedNote(found.slotDate, date));
      lookupRef.current?.select();
      showResults();
    } catch (err) {
      setError(err);
    } finally {
      scanning.current = false;
    }
  };

  // Check-in mở từ lần quét: báo kết quả ngay dưới ô tra cứu thay cho hộp thông báo, để quét người kế tiếp không phải đóng hộp
  const doneFromScan = (message) => {
    setDialog(null);
    setLookupMsg(message);
    reload({ silent: true });
  };

  const done = (message) => {
    setDialog(null);
    if (message) setNotice(message);
    reload({ silent: true });
  };

  const act = (key, a) => {
    setMenu(null);
    setError(null);
    if (key === 'checkin') return setDialog({ type: 'checkin', appt: a });
    if (key === 'undo-checkin') return setDialog({ type: 'undo', appt: a });
    if (key === 'reschedule') return setDialog({ type: 'reschedule', appt: a });
    if (key === 'cancel') return setDialog({ type: 'cancel', appt: a });
  };

  const dayLabel = isToday ? 'hôm nay' : `ngày ${fmtDate(date)}`;

  return (
    <>
      <div className="t-pagehead" style={{ gap: 20 }}>
        <div>
          <h1 className="t-h1">Lịch khám trong ngày</h1>
          <p className="t-text">Mỗi phiếu khám đã đặt hiện ở đây. Tiếp tân tìm theo mã phiếu khám rồi check-in cho bệnh nhân.</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
          <div className="t-datebar" ref={calRef}>
            <span className="t-label">Xem ngày</span>
            <div className="t-datebar-row">
              <button type="button" className="t-btn t-btn-ghost t-btn-icon" aria-label="Xem ngày trước" onClick={() => goDate(addDays(date, -1))}>
                <Icon name="chevronLeft" size={26} />
              </button>
              <button type="button" className="t-btn t-btn-ghost t-datebtn" aria-haspopup="dialog" aria-expanded={calOpen} onClick={() => setCalOpen((v) => !v)}>
                <Icon name="calendar" size={26} strokeWidth={1.75} />
                {isToday ? 'Hôm nay' : weekday(date)} · {fmtDate(date)}
              </button>
              <button type="button" className="t-btn t-btn-ghost t-btn-icon" aria-label="Xem ngày sau" onClick={() => goDate(addDays(date, 1))}>
                <Icon name="chevronRight" size={26} />
              </button>
              {!isToday && (
                <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 20px' }} onClick={() => goDate(today)}>
                  Về hôm nay
                </button>
              )}
            </div>
            {calOpen && (
              <div className="t-cal-pop" role="dialog" aria-label="Chọn ngày xem lịch" style={{ top: 'calc(100% + 10px)', left: 0, width: 440, maxWidth: 'calc(100vw - 48px)' }}>
                <MonthGrid value={date} onPick={goDate} marked={(iso) => marked.has(iso)} onMonth={onMonth} />
                <div className="t-cal-legend">
                  <span>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--green-600)' }} />
                    Ngày có lịch khám
                  </span>
                  <span>
                    <span style={{ width: 22, height: 22, borderRadius: 6, border: '2px solid var(--gold-500)', background: 'var(--gold-100)' }} />
                    Hôm nay
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
                  <button type="button" className="t-btn t-btn-primary" style={{ flex: '1 1 auto' }} onClick={() => goDate(today)}>
                    Chọn hôm nay
                  </button>
                  <button type="button" className="t-btn t-btn-ghost" onClick={() => setCalOpen(false)}>
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
          <button type="button" className="t-btn t-btn-primary t-btn-bold" style={{ padding: '0 26px' }} onClick={() => setDialog({ type: 'add' })}>
            <Icon name="calendarPlus" size={26} strokeWidth={1.75} />
            Thêm lịch khám
          </button>
        </div>
      </div>

      <form
        className="t-lookup"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <div className="t-field">
          <label htmlFor="lt-ma" className="t-label">
            Tra cứu nhanh bằng mã phiếu khám hoặc tên bệnh nhân
          </label>
          <input
            autoComplete="off"
            autoFocus
            ref={lookupRef}
            id="lt-ma"
            type="search"
            className="t-input"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
              setLookupMsg(null);
            }}
          />
        </div>
        <button type="submit" className="t-btn t-btn-primary" style={{ padding: '0 26px' }}>
          <Icon name="search" strokeWidth={1.75} />
          Tra cứu
        </button>
        {lookupMsg && (
          <p role="status" className="t-text" style={{ flexBasis: '100%', fontWeight: 600 }}>
            {lookupMsg}
          </p>
        )}
      </form>

      <div className="t-stats">
        <div className="t-stat">
          <p>Phiếu còn hiệu lực</p>
          <p>{active.length}</p>
        </div>
        <div className="t-stat green">
          <p>Đã đến</p>
          <p>{count('CHECKED_IN') + count('IN_PROGRESS') + count('COMPLETED')}</p>
        </div>
        <div className="t-stat gold">
          <p>Chưa đến</p>
          <p>{count('BOOKED')}</p>
        </div>
        <div className="t-stat">
          <p>Đặt hộ tại quầy</p>
          <p>{active.filter((a) => a.source === 'COUNTER').length}</p>
        </div>
      </div>

      {notice && <NoticeDialog onClose={() => setNotice(null)}>{notice}</NoticeDialog>}
      <ErrorAlert error={error || loadError} />

      <div className="t-card" id="lt-ketqua" style={{ scrollMarginTop: 24 }}>
        <div className="t-sorthead">
          <p className="t-label">
            Lịch khám {dayLabel} — {rows.length} phiếu
            {rows.some((a) => a.status === 'CANCELLED') && rows.some((a) => a.status !== 'CANCELLED') &&
              ` (kể cả ${rows.filter((a) => a.status === 'CANCELLED').length} phiếu đã huỷ)`}
          </p>
          {/* Tab Đã check-in luôn theo thứ tự hàng chờ nên không có nút xếp */}
          {filter !== 'CHECKED_IN' && (
            <div role="group" aria-label="Cách sắp xếp" className="t-sort">
              <span className="t-label">Xếp:</span>
              {SORTS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="t-filter"
                  aria-pressed={sort === key}
                  onClick={() => {
                    setSort(key);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div role="group" aria-label="Lọc theo trạng thái" className="t-filters t-filters-row" style={{ padding: '0 24px 18px' }}>
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="t-filter"
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {label}
              <span className="t-filter-n">{key === 'all' ? all.length : count(key)}</span>
            </button>
          ))}
        </div>
        {loading && !data && <Loading />}
        {data && all.length > 0 && rows.length > 0 && (
          <div className="t-scroll">
            <div role="table" aria-label="Lịch khám trong ngày" className={`t-table t-sched ${withNo ? 'with-no' : ''}`}>
              <div role="row" className="t-tr t-thead">
                {withNo && (
                  <div role="columnheader" className="t-th">
                    Thứ tự
                  </div>
                )}
                <div role="columnheader" className="t-th">
                  Mã phiếu khám
                </div>
                <div role="columnheader" className="t-th">
                  Bệnh nhân
                </div>
                <div role="columnheader" className="t-th t-c">
                  Giờ khám
                </div>
                <div role="columnheader" className="t-th t-c">
                  Trạng thái
                </div>
                <div role="columnheader" className="t-th t-c">
                  Thao tác
                </div>
              </div>
              <div role="rowgroup" className="t-tbody">
                {shown.map((a) => {
                  const note = stateNote(a, isToday);
                  const prio = a.status === 'CHECKED_IN' && a.checkin?.priorityGroup === 'PRIORITY';
                  return (
                    <div
                      key={a.id}
                      role="row"
                      className={`t-tr ${a.status === 'CANCELLED' ? 'cancel' : prio ? 'prio' : ''}`}
                      style={menu === a.id ? { position: 'relative', zIndex: 30 } : undefined}
                    >
                      {withNo && (
                        <div role="cell" className="t-td t-queue-no sc-no">
                          {a.checkin?.queueNo ?? ''}
                        </div>
                      )}
                      <div role="cell" className="t-td sc-code">
                        <span className="t-td-code">{a.ticketCode}</span>
                        {a.source === 'COUNTER' && <span className="t-td-sub">Đặt hộ tại quầy</span>}
                      </div>
                      <div role="cell" className="t-td sc-pt">
                        <span className="t-td-name">{a.patient?.fullName}</span>
                        <span className="t-td-sub">{a.patient?.phone}</span>
                      </div>
                      <div role="cell" className="t-td t-text t-c sc-time">
                        {shortTime(a.slotStart)}
                      </div>
                      <div role="cell" className="t-td t-c sc-st">
                        <StatusChip a={a} />
                        {/* Mỗi bác sĩ một hàng chờ: số thứ tự ở cột đầu là thứ tự trong hàng của bác sĩ này */}
                        {(a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS') && a.checkin?.doctorName && (
                          <span className="t-state-note">BS {a.checkin.doctorName}</span>
                        )}
                        {note && <span className="t-state-note">{note}</span>}
                      </div>
                      <div role="cell" className="t-td t-td-act t-c sc-act">
                        <RowMenu
                          a={a}
                          isToday={isToday}
                          isPast={isPast}
                          open={menu === a.id}
                          onToggle={() => setMenu((m) => (m === a.id ? null : a.id))}
                          act={act}
                        />
                      </div>
                      {a.status === 'CANCELLED' && (
                        <div role="cell" className="t-cancel-reason">
                          <strong>Lý do huỷ:</strong> {a.cancelReason || 'Không ghi'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {data && all.length > 0 && rows.length === 0 && (
          <div className="t-empty">
            <p>Không tìm thấy lịch khám nào</p>
            <p className="t-text">
              Kiểm tra lại mã phiếu khám, tên bệnh nhân hoặc bộ lọc trạng thái. Bệnh nhân chưa có lịch thì bấm <strong>Thêm lịch khám</strong> để đặt hộ.
            </p>
          </div>
        )}
        {data && all.length === 0 && (
          <div className="t-empty">
            <p>Ngày này chưa có lịch khám</p>
            <p className="t-text">
              Bệnh nhân muốn khám ngày này thì bấm <strong>Thêm lịch khám</strong> để đặt hộ.
            </p>
          </div>
        )}
        <Pager page={current} total={rows.length} unit="lượt khám" onPage={setPage} />
      </div>

      {dialog?.type === 'add' && (
        <AddAppointmentDialog
          patient={dialog.patient}
          onClose={() => setDialog(null)}
          onBooked={(message, appt, finished) => {
            reload({ silent: true });
            if (message) setNotice(message);
            if (finished) setDialog(null);
            if (appt && appt.slotDate !== date && !message) setParams(appt.slotDate === today ? {} : { ngay: appt.slotDate });
          }}
        />
      )}
      {dialog?.type === 'checkin' && <CheckinDialog appt={dialog.appt} onClose={() => setDialog(null)} onDone={dialog.fromScan ? doneFromScan : done} />}
      {dialog?.type === 'undo' && <UndoCheckinDialog appt={dialog.appt} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.type === 'reschedule' && <RescheduleDialog appt={dialog.appt} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.type === 'cancel' && <CancelDialog appt={dialog.appt} onClose={() => setDialog(null)} onDone={done} />}
    </>
  );
}
