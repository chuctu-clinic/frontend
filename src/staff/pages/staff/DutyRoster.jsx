import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { addDays, fmtDate, shortTime } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { isAdmin, useSession } from '../../../shared/lib/session.jsx';
import { DUTY_SHIFTS } from '../../../shared/domain/constants.js';
import { weekDays } from '../../lib/duty.js';
import { TDialog } from '../../components/dialogs.jsx';
import { DutyCellDialog, cellTitle } from './DutyCellDialog.jsx';
import { WeekPicker } from './WeekPicker.jsx';
import './dutyRoster.css';

const DAY_LONG = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const ROLES = [
  ['DOCTOR', 'Bác sĩ'],
  ['TECHNICIAN', 'Kỹ thuật viên'],
  ['RECEPTIONIST', 'Tiếp tân'],
];
const SHIFTS = ['MORNING', 'AFTERNOON'];

/** Tên của một vai trò dạng thẻ, hiện đủ mọi người; người đang xem đứng đầu và tô vàng. */
function RoleNames({ people, meId, linkable }) {
  const isMe = (p) => String(p.id) === String(meId);
  const ordered = [...people.filter(isMe), ...people.filter((p) => !isMe(p))];
  return (
    <dd>
      {ordered.map((p) => {
        const cls = isMe(p) ? 'lt-name lt-me' : 'lt-name';
        // Admin bấm tên để mở chi tiết tài khoản (trang đó chỉ Admin vào được)
        return linkable ? (
          <Link key={p.id} to={`/noi-bo/quan-tri/tai-khoan/${p.id}`} state={{ from: 'lich-truc' }} className={`${cls} lt-name-link`}>
            {p.fullName}
          </Link>
        ) : (
          <span key={p.id} className={cls}>
            {p.fullName}
          </span>
        );
      })}
    </dd>
  );
}

/** Danh sách người trong một ca: mỗi vai trò một nhóm (nhãn và số người, dưới là thẻ tên). */
function CellStaff({ staff, meId, linkable }) {
  if (!staff.length) return <p className="lt-empty">Chưa xếp lịch</p>;
  return (
    <dl className="lt-roles">
      {ROLES.map(([role, label]) => {
        const people = staff.filter((s) => s.role === role);
        if (!people.length) return null;
        return (
          <div key={role} className="lt-role">
            <dt>
              {label} <span className="lt-count">{people.length}</span>
            </dt>
            <RoleNames people={people} meId={meId} linkable={linkable} />
          </div>
        );
      })}
    </dl>
  );
}

/** Nút thêm / sửa ca, ở góc phải dòng đầu khối ca, tách khỏi danh sách tên. */
function EditButton({ date, shift, empty, onClick }) {
  // Ca chưa xếp ai: nút "Thêm"; đã có người: nút "Sửa"
  const verb = empty ? 'Thêm' : 'Sửa';
  return (
    <button type="button" className={empty ? 'lt-edit lt-add' : 'lt-edit'} aria-label={`${verb} lịch ${cellTitle(date, shift).toLowerCase()}`} onClick={onClick}>
      <Icon name={empty ? 'plus' : 'edit'} size={14} strokeWidth={2} />
      {verb}
    </button>
  );
}

const shiftHours = (info) => `${shortTime(info.start)}–${shortTime(info.end)}`;

/** Lịch trực theo tuần: mọi nhân viên nội bộ xem; admin xếp các ca chưa kết thúc, tiếp tân sửa ca chưa kết thúc của hôm nay. */
export default function DutyRoster() {
  useDocumentTitle('Lịch trực');
  const { user } = useSession();
  const admin = isAdmin(user);
  // null: tuần hiện tại theo giờ server
  const [week, setWeek] = useState(null);
  const { data, error, loading, reload } = useAsync(() => api.get(week ? `/staff/duty-roster?week=${week}` : '/staff/duty-roster'), [week]);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState(null);
  // Hỏi lại trước khi chép; sau khi chép giữ danh sách ca vừa được điền để hoàn tác một lần bấm
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [undo, setUndo] = useState(null);

  const go = (next) => {
    setNotice(null);
    setCopyError(null);
    setUndo(null);
    if (next === week) reload();
    else setWeek(next);
  };

  // Ca đã kết thúc (ngày đã qua, hoặc ca của hôm nay đã hết giờ theo server) thì không sửa được nữa
  const ended = (date, shift) => date < data.today || (date === data.today && (data.endedShifts || []).includes(shift));

  const canEdit = (date, shift) => {
    if (!data || ended(date, shift)) return false;
    if (admin) return true;
    return user.role === 'RECEPTIONIST' && date === data.today;
  };

  const weekUrl = (w) => `/staff/duty-roster?week=${w}`;
  // Các ca (ngày, ca) đang có người trong một bản lịch tuần
  const filledCells = (roster) => {
    const out = new Set();
    for (const d of roster.days) for (const shift of SHIFTS) if (d[shift]?.length) out.add(`${d.date}|${shift}`);
    return out;
  };

  const copyWeek = async () => {
    setConfirming(false);
    setCopying(true);
    setNotice(null);
    setCopyError(null);
    setUndo(null);
    try {
      const before = filledCells(data);
      const { copied, source } = await api.post('/admin/duty-roster/copy-week', { week: data.week });
      if (copied > 0) {
        // Chép chỉ điền ca còn trống: ca vừa có người mà trước đó trống chính là ca vừa chép
        const after = await api.get(weekUrl(data.week));
        const cells = [...filledCells(after)].filter((k) => !before.has(k));
        setUndo({ week: data.week, cells });
        setNotice(`Đã chép lịch tuần trước vào ${copied} ca còn trống.`);
      } else if (source > 0) setNotice('Không có ca trống nào để chép từ tuần trước.');
      else setNotice('Tuần trước chưa có lịch để chép.');
      reload({ silent: true });
    } catch (err) {
      setCopyError(err);
    } finally {
      setCopying(false);
    }
  };

  // Hoàn tác: để trống lại đúng các ca vừa chép (ca đã có lịch từ trước không đụng tới)
  const undoCopy = async () => {
    setCopying(true);
    setCopyError(null);
    try {
      for (const key of undo.cells) {
        const [date, shift] = key.split('|');
        await api.put(`/staff/duty-roster/${date}/${shift}`, { userIds: [] });
      }
      setNotice(`Đã hoàn tác: bỏ lịch của ${undo.cells.length} ca vừa chép.`);
      setUndo(null);
    } catch (err) {
      setCopyError(err);
    } finally {
      setCopying(false);
      reload({ silent: true });
    }
  };

  // Xoá lịch cả tuần (các ca chưa kết thúc): cách gỡ khi đã rời trang và mất nút Hoàn tác
  const clearableCells = () =>
    data ? [...filledCells(data)].filter((k) => !ended(...k.split('|'))) : [];

  const clearWeek = async () => {
    const cells = clearableCells();
    setClearing(false);
    setCopying(true);
    setNotice(null);
    setCopyError(null);
    setUndo(null);
    try {
      for (const key of cells) {
        const [date, shift] = key.split('|');
        await api.put(`/staff/duty-roster/${date}/${shift}`, { userIds: [] });
      }
      setNotice(`Đã xoá lịch của ${cells.length} ca trong tuần.`);
    } catch (err) {
      setCopyError(err);
    } finally {
      setCopying(false);
      reload({ silent: true });
    }
  };

  const days = data ? weekDays(data.week) : [];
  // Tuần đã qua hết thì không còn ô nào chép vào được
  const weekPassed = data ? days[6] < data.today : false;
  const byDate = Object.fromEntries((data?.days || []).map((d) => [d.date, d]));

  return (
    <>
      <div className="t-pagehead">
        <h1 className="t-h1">Lịch trực</h1>
      </div>

      <div className="lt-bar">
        <div className="lt-nav">
          <button type="button" className="t-btn t-btn-ghost t-btn-icon" disabled={!data} onClick={() => go(addDays(data.week, -7))} aria-label="Tuần trước">
            <Icon name="chevronLeft" size={26} />
          </button>
          {/* Bấm vào tiêu đề tuần để mở lịch tháng và nhảy tới tuần bất kỳ */}
          <WeekPicker
            label={data ? `Tuần ${fmtDate(days[0]).slice(0, 5)} – ${fmtDate(days[6])}` : 'Đang tải…'}
            week={data?.week}
            today={data?.today}
            disabled={!data}
            onPick={(monday) => go(monday)}
          />
          <button type="button" className="t-btn t-btn-ghost t-btn-icon" disabled={!data} onClick={() => go(addDays(data.week, 7))} aria-label="Tuần sau">
            <Icon name="chevronRight" size={26} />
          </button>
          <button type="button" className="t-btn t-btn-ghost" onClick={() => go(null)}>
            Tuần này
          </button>
        </div>
        {admin && !weekPassed && (
          <div className="lt-actions">
            {clearableCells().length > 0 && (
              <button type="button" className="t-btn t-btn-ghost" disabled={copying} onClick={() => setClearing(true)}>
                <Icon name="trash" size={18} />
                Xoá lịch tuần
              </button>
            )}
            <button type="button" className="t-btn t-btn-gold" disabled={!data || copying} onClick={() => setConfirming(true)}>
              Chép lịch tuần trước
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div role="status" className="t-tint-gold lt-notice">
          <span>{notice}</span>
          {undo && undo.week === data?.week && (
            <button type="button" className="t-btn t-btn-ghost" disabled={copying} onClick={undoCopy}>
              <Icon name="undo" size={18} />
              {copying ? 'Đang hoàn tác…' : 'Hoàn tác'}
            </button>
          )}
        </div>
      )}
      <ErrorAlert error={copyError} />
      <ErrorAlert error={error} />
      {loading && !data && <Loading />}

      {data && (
        <section className="t-card lt-card" aria-label="Lịch trực trong tuần">
          {/* Mỗi ngày một hàng, hai ca cạnh nhau; khung hẹp thì hai ca xếp chồng. Không cuộn ngang. */}
          {/* Tiêu đề cột dính trên đầu khi cuộn; mỗi ca một nhãn có viền màu riêng nằm đúng trên cột của nó */}
          <div className="lt-head" aria-hidden="true">
            <span className="lt-head-day">Ngày</span>
            {SHIFTS.map((shift) => (
              <span key={shift} className={`lt-head-shift lt-head-${shift.toLowerCase()}`}>
                <b>Ca {DUTY_SHIFTS[shift].label.toLowerCase()}</b>
                <small>{shiftHours(DUTY_SHIFTS[shift])}</small>
              </span>
            ))}
          </div>
          <ul className="lt-days">
            {days.map((date, i) => {
              const today = date === data.today;
              return (
                <li key={date} className={today ? 'lt-day lt-today' : 'lt-day'}>
                  <h2 className="lt-dayhead">
                    <span className="lt-dow">{DAY_LONG[i]}</span>
                    <span className="lt-date">{fmtDate(date).slice(0, 5)}</span>
                    {today && <span className="lt-badge">Hôm nay</span>}
                  </h2>
                  {SHIFTS.map((shift) => {
                    const info = DUTY_SHIFTS[shift];
                    const staff = byDate[date]?.[shift] || [];
                    const now = today && shift === data.currentShift;
                    return (
                      <div key={shift} className={now ? 'lt-shift lt-now' : 'lt-shift'} aria-current={now ? 'time' : undefined}>
                        <div className="lt-shift-top">
                          <span className="lt-shift-name">
                            Ca {info.label.toLowerCase()} <small>{shiftHours(info)}</small>
                          </span>
                          {staff.length > 0 && <span className="lt-total">{staff.length} người</span>}
                          {now && <span className="lt-now-tag">Đang trực</span>}
                          {canEdit(date, shift) && <EditButton date={date} shift={shift} empty={staff.length === 0} onClick={() => setEditing({ date, shift, staff, current: now })} />}
                        </div>
                        <CellStaff staff={staff} meId={user.id} linkable={admin} />
                      </div>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {confirming && data && (
        <TDialog title="Chép lịch tuần trước" tone="gold" width={560} onClose={() => setConfirming(false)}>
          <div className="t-dialog-body">
            <p className="t-text" style={{ margin: 0 }}>
              Chép lịch tuần {fmtDate(addDays(data.week, -7)).slice(0, 5)} – {fmtDate(addDays(data.week, -1))} sang tuần{' '}
              <b>
                {fmtDate(days[0]).slice(0, 5)} – {fmtDate(days[6])}
              </b>
              ?
            </p>
            <p className="t-text" style={{ margin: 0 }}>
              Chỉ điền vào các ca còn trống chưa kết thúc, ca đã có lịch giữ nguyên. Chép nhầm thì bấm Hoàn tác ngay sau đó.
            </p>
            <div className="t-actions">
              <button type="button" className="t-btn t-btn-gold t-btn-bold t-btn-grow" onClick={copyWeek}>
                Chép lịch
              </button>
              <button type="button" className="t-btn t-btn-ghost" onClick={() => setConfirming(false)}>
                Huỷ
              </button>
            </div>
          </div>
        </TDialog>
      )}

      {clearing && data && (
        <TDialog title="Xoá lịch tuần" tone="red" width={560} alert onClose={() => setClearing(false)}>
          <div className="t-dialog-body">
            <p className="t-text" style={{ margin: 0 }}>
              Xoá lịch trực của <b>{clearableCells().length} ca</b> trong tuần{' '}
              <b>
                {fmtDate(days[0]).slice(0, 5)} – {fmtDate(days[6])}
              </b>{' '}
              (các ca chưa kết thúc)? Các ca này sẽ để trống, ca đã kết thúc giữ nguyên.
            </p>
            <div className="t-actions">
              <button type="button" className="t-btn t-btn-danger t-btn-grow" onClick={clearWeek}>
                Xoá lịch
              </button>
              <button type="button" className="t-btn t-btn-ghost" onClick={() => setClearing(false)}>
                Huỷ
              </button>
            </div>
          </div>
        </TDialog>
      )}

      {editing && (
        <DutyCellDialog
          {...editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice(null);
            // Đã sửa tay sau khi chép: hoàn tác có thể xoá mất phần vừa sửa nên bỏ
            setUndo(null);
            reload({ silent: true });
          }}
        />
      )}
    </>
  );
}
