import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';

// Bộ chọn tuần của trang Lịch trực: bấm vào tiêu đề tuần để mở lịch tháng, mỗi hàng là một tuần (thứ Hai đầu hàng).
// Ngày làm việc dạng chuỗi ISO yyyy-mm-dd, tính theo UTC để không lệch múi giờ.

const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

const toIso = (d) => d.toISOString().slice(0, 10);
const parse = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const addDaysIso = (iso, n) => {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
};
/** Thứ Hai của tuần chứa ngày iso. */
const mondayOf = (iso) => addDaysIso(iso, -((parse(iso).getUTCDay() + 6) % 7));

/** 6 hàng tuần phủ kín tháng (year, month 0-11): mảng các tuần, mỗi tuần 7 ngày ISO. */
function monthWeeks(year, month) {
  let start = mondayOf(toIso(new Date(Date.UTC(year, month, 1))));
  const weeks = [];
  for (let w = 0; w < 6; w++) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDaysIso(start, i)));
    start = addDaysIso(start, 7);
  }
  return weeks;
}

/**
 * label: chữ trên nút (Tuần dd/mm – dd/mm/yyyy). week: thứ Hai của tuần đang xem. today: hôm nay (giờ VN, từ server).
 * onPick(monday): chọn một tuần.
 */
export function WeekPicker({ label, week, today, disabled, onPick }) {
  const [open, setOpen] = useState(false);
  // Tháng đang hiện trên lịch; chế độ 'days' (lưới ngày) hoặc 'months' (chọn tháng trong năm)
  // (Đặt lại mỗi lần mở; lúc trang mới tải chưa có tuần nên chưa tính được)
  const [view, setView] = useState({ y: 0, m: 0, mode: 'days' });
  const [hover, setHover] = useState(null);
  const boxRef = useRef(null);
  const buttonRef = useRef(null);

  // Mở lịch: hiện tháng của tuần đang xem (lấy theo thứ Năm của tuần để tuần vắt hai tháng rơi vào tháng chứa nhiều ngày hơn)
  const toggle = () => {
    if (!open && week) {
      const mid = parse(addDaysIso(week, 3));
      setView({ y: mid.getUTCFullYear(), m: mid.getUTCMonth(), mode: 'days' });
    }
    setOpen(!open);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const shiftMonth = (n) =>
    setView((v) => {
      const d = new Date(Date.UTC(v.y, v.m + n, 1));
      return { ...v, y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });

  const pick = (iso) => {
    setOpen(false);
    setHover(null);
    onPick(mondayOf(iso));
    buttonRef.current?.focus();
  };

  const todayMonday = today ? mondayOf(today) : null;
  const hoverMonday = hover ? mondayOf(hover) : null;

  return (
    <div className="lt-picker">
      <button
        ref={buttonRef}
        type="button"
        className="lt-title"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-live="polite"
        disabled={disabled}
        onClick={toggle}
      >
        {label}
        <Icon name="chevronDown" size={20} strokeWidth={2.25} />
      </button>

      {open && (
        <div ref={boxRef} className="lt-cal" role="dialog" aria-label="Chọn tuần">
          <div className="lt-cal-head">
            <button type="button" className="lt-cal-nav" aria-label={view.mode === 'days' ? 'Tháng trước' : 'Năm trước'} onClick={() => (view.mode === 'days' ? shiftMonth(-1) : shiftMonth(-12))}>
              <Icon name="chevronLeft" size={20} />
            </button>
            <button type="button" className="lt-cal-month" onClick={() => setView((v) => ({ ...v, mode: v.mode === 'days' ? 'months' : 'days' }))}>
              {view.mode === 'days' ? `${MONTHS[view.m]}, ${view.y}` : `Năm ${view.y}`}
            </button>
            <button type="button" className="lt-cal-nav" aria-label={view.mode === 'days' ? 'Tháng sau' : 'Năm sau'} onClick={() => (view.mode === 'days' ? shiftMonth(1) : shiftMonth(12))}>
              <Icon name="chevronRight" size={20} />
            </button>
          </div>

          {view.mode === 'months' ? (
            <div className="lt-cal-months">
              {MONTHS.map((name, m) => {
                const isCur = week && parse(addDaysIso(week, 3)).getUTCFullYear() === view.y && parse(addDaysIso(week, 3)).getUTCMonth() === m;
                return (
                  <button key={name} type="button" className={isCur ? 'lt-cal-mo is-current' : 'lt-cal-mo'} onClick={() => setView((v) => ({ ...v, m, mode: 'days' }))}>
                    {name}
                  </button>
                );
              })}
            </div>
          ) : (
            <table className="lt-cal-grid" onMouseLeave={() => setHover(null)}>
              <thead>
                <tr>
                  {DOW.map((d) => (
                    <th key={d} scope="col">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthWeeks(view.y, view.m).map((days) => {
                  const monday = days[0];
                  const cls = ['lt-cal-week', monday === week && 'is-selected', monday === hoverMonday && 'is-hover', monday === todayMonday && 'is-this'].filter(Boolean).join(' ');
                  return (
                    <tr key={monday} className={cls}>
                      {days.map((iso) => {
                        const d = parse(iso);
                        const out = d.getUTCMonth() !== view.m;
                        const dcls = ['lt-cal-day', out && 'is-out', iso === today && 'is-today'].filter(Boolean).join(' ');
                        return (
                          <td key={iso}>
                            <button
                              type="button"
                              className={dcls}
                              aria-label={`Tuần có ngày ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`}
                              onMouseEnter={() => setHover(iso)}
                              onFocus={() => setHover(iso)}
                              onClick={() => pick(iso)}
                            >
                              {d.getUTCDate()}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          <div className="lt-cal-foot">
            <span className="lt-cal-key">
              <i className="lt-cal-swatch" /> Tuần đang xem
            </span>
            <button type="button" className="lt-cal-today" disabled={!today} onClick={() => pick(today)}>
              Về tuần này
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
