import { useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { addDays, fmtDate, shortTime } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { isAdmin, useSession } from '../../../shared/lib/session.jsx';
import { DUTY_SHIFTS } from '../../../shared/domain/constants.js';
import { weekDays } from '../../lib/duty.js';
import { DutyCellDialog, cellTitle } from './DutyCellDialog.jsx';
import './dutyRoster.css';

const DAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const ROLES = [
  ['DOCTOR', 'BS'],
  ['TECHNICIAN', 'KTV'],
  ['RECEPTIONIST', 'TT'],
];
const SHIFTS = ['MORNING', 'AFTERNOON'];

/** Danh sách người trong một ô, mỗi vai trò một dòng; tên người đang xem tô vàng. */
function CellStaff({ staff, meId }) {
  if (!staff.length) return <span className="lt-empty">Chưa xếp lịch</span>;
  return ROLES.map(([role, abbr]) => {
    const people = staff.filter((s) => s.role === role);
    if (!people.length) return null;
    return (
      <span key={role} className="lt-row">
        <b className="lt-abbr">{abbr}</b>
        <span>
          {people.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ', '}
              {String(p.id) === String(meId) ? <mark className="lt-me">{p.fullName}</mark> : p.fullName}
            </span>
          ))}
        </span>
      </span>
    );
  });
}

/** Lịch trực theo tuần: mọi nhân viên nội bộ xem; admin xếp lịch từ hôm nay trở đi, tiếp tân sửa ca của hôm nay. */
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

  const go = (next) => {
    setNotice(null);
    setCopyError(null);
    if (next === week) reload();
    else setWeek(next);
  };

  const canEdit = (date) => {
    if (!data) return false;
    if (admin) return date >= data.today;
    return user.role === 'RECEPTIONIST' && date === data.today;
  };

  const copyWeek = async () => {
    setCopying(true);
    setNotice(null);
    setCopyError(null);
    try {
      const { copied } = await api.post('/admin/duty-roster/copy-week', { week: data.week });
      setNotice(copied === 0 ? 'Tuần trước chưa có lịch để chép.' : `Đã chép lịch tuần trước vào ${copied} ca còn trống.`);
      reload({ silent: true });
    } catch (err) {
      setCopyError(err);
    } finally {
      setCopying(false);
    }
  };

  const days = data ? weekDays(data.week) : [];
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
          <p className="lt-title" aria-live="polite">
            {data ? `Tuần ${fmtDate(days[0]).slice(0, 5)} – ${fmtDate(days[6])}` : 'Đang tải…'}
          </p>
          <button type="button" className="t-btn t-btn-ghost t-btn-icon" disabled={!data} onClick={() => go(addDays(data.week, 7))} aria-label="Tuần sau">
            <Icon name="chevronRight" size={26} />
          </button>
          <button type="button" className="t-btn t-btn-ghost" onClick={() => go(null)}>
            Tuần này
          </button>
        </div>
        {admin && (
          <button type="button" className="t-btn t-btn-gold" disabled={!data || copying} onClick={copyWeek}>
            Chép lịch tuần trước
          </button>
        )}
      </div>

      {notice && (
        <div role="status" className="t-tint-gold" style={{ padding: '14px 20px', fontWeight: 600 }}>
          {notice}
        </div>
      )}
      <ErrorAlert error={copyError} />
      <ErrorAlert error={error} />
      {loading && !data && <Loading />}

      {data && (
        <section className="t-card lt-card" aria-label="Lịch trực trong tuần">
          <div className="lt-scroll">
            <table className="lt-table">
              <thead>
                <tr>
                  <th scope="col" className="lt-corner">
                    <span className="sr-only">Ca</span>
                  </th>
                  {days.map((date, i) => (
                    <th key={date} scope="col" className={date === data.today ? 'lt-today' : undefined}>
                      {DAY_SHORT[i]} {fmtDate(date).slice(0, 5)}
                      {date === data.today && <span className="lt-today-tag"> · hôm nay</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SHIFTS.map((shift) => {
                  const info = DUTY_SHIFTS[shift];
                  return (
                    <tr key={shift}>
                      <th scope="row" className="lt-shift">
                        {info.label}
                        <small>
                          {shortTime(info.start)}–{shortTime(info.end)}
                        </small>
                      </th>
                      {days.map((date) => {
                        const staff = byDate[date]?.[shift] || [];
                        const today = date === data.today;
                        const now = today && shift === data.currentShift;
                        const cls = [today && 'lt-today', now && 'lt-now'].filter(Boolean).join(' ');
                        return (
                          <td key={date} className={cls || undefined} aria-current={now ? 'time' : undefined}>
                            {canEdit(date) && (
                              <button
                                type="button"
                                className="lt-edit"
                                aria-label={`Sửa ${cellTitle(date, shift).toLowerCase()}`}
                                onClick={() => setEditing({ date, shift, staff, current: now })}
                              >
                                <Icon name="edit" size={16} strokeWidth={2} />
                                Sửa
                              </button>
                            )}
                            <CellStaff staff={staff} meId={user.id} />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing && (
        <DutyCellDialog
          {...editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice(null);
            reload({ silent: true });
          }}
        />
      )}
    </>
  );
}
