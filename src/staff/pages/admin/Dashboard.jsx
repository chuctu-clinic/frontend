import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { fmtDate, fmtTime, shortTime } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { DUTY_SHIFTS, ROLE_LABELS } from '../../../shared/domain/constants.js';
import './admin.css';

const clock = (value) => fmtTime(value).replace(/^0/, '');

/**
 * Phiếu khám hôm nay: thanh tiến độ của các phiếu còn hiệu lực (huỷ tính riêng) và chú thích theo trạng thái.
 * Bấm một trạng thái thì mở Lịch trong ngày đã lọc sẵn trạng thái đó.
 */
function TodayStats({ appointments }) {
  const by = appointments.byStatus || {};
  const parts = [
    ['COMPLETED', 'Đã hoàn thành', by.COMPLETED || 0, 'done'],
    ['IN_PROGRESS', 'Đang khám, điều trị', by.IN_PROGRESS || 0, 'doing'],
    ['CHECKED_IN', 'Đã check-in', by.CHECKED_IN || 0, 'in'],
    ['BOOKED', 'Chưa đến', by.BOOKED || 0, 'booked'],
  ];
  const active = parts.reduce((sum, p) => sum + p[2], 0);
  const cancelled = by.CANCELLED || 0;
  const donePct = active ? Math.round(((by.COMPLETED || 0) / active) * 100) : 0;

  return (
    <section className="db-panel db-today" aria-labelledby="db-homnay">
      <div className="db-today-head">
        <div>
          <h2 id="db-homnay" className="t-eyebrow">
            Phiếu khám hôm nay
          </h2>
          <p className="db-big">
            {active} <span>phiếu còn hiệu lực</span>
          </p>
        </div>
        <p className="db-pct">
          <strong>{donePct}%</strong> đã hoàn thành
        </p>
      </div>

      <div className="db-bar" aria-hidden="true">
        {active > 0 &&
          parts.map(([key, , value, tone]) => value > 0 && <span key={key} className={`db-bar-seg ${tone}`} style={{ flexGrow: value }} />)}
      </div>

      <ul className="db-legend">
        {parts.map(([key, label, value, tone]) => (
          <li key={key}>
            <Link to={`/noi-bo/lich-trong-ngay?loc=${key}`} className="db-legend-item">
              <span className="db-legend-value">{value}</span>
              <span className="db-legend-label">
                <span className={`db-dot ${tone}`} />
                {label}
              </span>
            </Link>
          </li>
        ))}
        <li>
          <Link to="/noi-bo/lich-trong-ngay?loc=CANCELLED" className="db-legend-item muted">
            <span className="db-legend-value">{cancelled}</span>
            <span className="db-legend-label">
              <span className="db-dot cancel" />
              Đã huỷ
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}

/** Hàng đợi lúc này: số lượt ở từng bước khám, 5 chỗ điều trị và vài người chờ khám kế tiếp. */
function QueueNow({ queue }) {
  const next = queue.waiting.slice(0, 3);
  const steps = [
    ['Chờ khám', queue.waitingCount],
    ['Đang khám', queue.examining?.length || 0],
    ['Chờ điều trị', queue.treatmentWaitingCount],
    ['Đang điều trị', `${queue.inRoomCount}/${queue.capacity}`],
    ['Chờ kết luận', queue.awaitingConclusion?.length || 0],
    ['Xong', queue.completedCount],
  ];
  return (
    <section className="db-panel db-queue-panel" aria-labelledby="db-hangdoi">
      <div className="db-panel-head">
        <h2 id="db-hangdoi" className="t-h2">
          Hàng đợi lúc này
        </h2>
        <Link to="/noi-bo/man-hinh-cho" target="_blank" rel="noopener" className="db-link">
          <Icon name="external" size={18} strokeWidth={1.75} />
          Màn hình chờ
        </Link>
      </div>

      <ol className="db-steps">
        {steps.map(([label, value]) => (
          <li key={label}>
            <span className="db-step-value">{value}</span>
            <span className="db-step-label">{label}</span>
          </li>
        ))}
      </ol>

      <div className="db-queue">
        <div>
          <h3 className="db-sub">Chỗ điều trị</h3>
          <ul className="db-seats">
            {queue.seats.map((s) => (
              <li key={s.seatNo} className={s.empty ? 'is-empty' : ''}>
                <span className="db-seat-no">{s.seatNo}</span>
                <span className="db-seat-name">{s.empty ? 'Trống' : s.patient?.fullName}</span>
                {!s.empty && <span className="db-seat-sub">{clock(s.enteredAt)}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="db-sub">Chờ khám kế tiếp</h3>
          {next.length === 0 ? (
            <p className="t-text">Chưa có ai đang chờ.</p>
          ) : (
            <ol className="db-next">
              {next.map((w, i) => (
                <li key={w.id}>
                  <span className={`db-next-no ${w.priorityGroup === 'PRIORITY' ? 'prio' : ''}`}>{i + 1}</span>
                  <span className="db-seat-name">{w.patient?.fullName}</span>
                  <span className="db-seat-sub">{w.waitedMinutes} phút</span>
                </li>
              ))}
            </ol>
          )}
          {queue.waitingCount > next.length && <p className="db-more">và {queue.waitingCount - next.length} người nữa</p>}
        </div>
      </div>

      <Link to="/noi-bo/hang-doi" className="t-btn t-btn-primary db-cta">
        Mở hàng đợi
        <Icon name="arrowRight" size={20} strokeWidth={1.75} />
      </Link>
    </section>
  );
}

/** Khung giờ trong ngày, mỗi khung một dòng: thanh đã check-in / đã đặt trên sức chứa. */
function Slots({ slots }) {
  if (!slots?.length) return null;
  return (
    <section className="db-panel db-slots-panel" aria-labelledby="db-khunggio">
      <div className="db-panel-head">
        <h2 id="db-khunggio" className="t-h2">
          Khung giờ
        </h2>
      </div>
      <ul className="db-slots">
        {slots.map((s) => {
          const full = s.booked >= s.capacity;
          const checkedIn = s.checkins?.length || 0;
          const pct = (n) => `${Math.min(100, (n / s.capacity) * 100)}%`;
          return (
            <li key={s.start} className={full ? 'full' : ''}>
              <span className="db-slot-time">{shortTime(s.start)}</span>
              <span className="db-slot-bar" title={`Đã check-in ${checkedIn} · Chưa đến ${s.notArrived}`}>
                <span className="booked" style={{ width: pct(s.booked) }} />
                <span className="in" style={{ width: pct(Math.min(checkedIn, s.booked)) }} />
              </span>
              <span className="db-slot-count">{full ? 'Đầy' : `${s.booked}/${s.capacity}`}</span>
            </li>
          );
        })}
      </ul>
      <ul className="db-slot-legend" aria-label="Chú thích">
        <li>
          <span className="db-dot doing" />
          Đã check-in
        </li>
        <li>
          <span className="db-dot in" />
          Đã đặt
        </li>
      </ul>
    </section>
  );
}

/** Lịch trực hôm nay: hai ca, người trực xếp theo vai trò; ca đang diễn ra được làm nổi, ca đã hết làm mờ. */
function DutyToday({ roster }) {
  const day = roster.days.find((d) => d.date === roster.today);
  if (!day) return null;
  const roles = ['DOCTOR', 'TECHNICIAN', 'RECEPTIONIST'];
  return (
    <section className="db-panel" aria-labelledby="db-lichtruc">
      <div className="db-panel-head">
        <h2 id="db-lichtruc" className="t-h2">
          Lịch trực hôm nay
        </h2>
        <Link to="/noi-bo/lich-truc" className="db-link">
          Xem lịch trực
        </Link>
      </div>
      <div className="db-duty">
        {Object.entries(DUTY_SHIFTS).map(([key, shift]) => {
          const people = day[key] || [];
          const now = roster.currentShift === key;
          const ended = (roster.endedShifts || []).includes(key);
          return (
            <div key={key} className={`db-shift ${now ? 'is-now' : ''} ${ended ? 'is-ended' : ''}`}>
              <div className="db-shift-head">
                <span className="db-shift-name">Ca {shift.label.toLowerCase()}</span>
                <span className="db-shift-time">
                  {shortTime(shift.start)}–{shortTime(shift.end)}
                </span>
                {now && <span className="db-shift-badge">Đang trực</span>}
                {ended && <span className="db-shift-ended">Đã hết ca</span>}
              </div>
              {people.length === 0 ? (
                <p className="db-shift-empty">Chưa xếp ai.</p>
              ) : (
                <dl className="db-shift-roles">
                  {roles.map((role) => {
                    const names = people.filter((p) => p.role === role);
                    if (names.length === 0) return null;
                    return (
                      <div key={role}>
                        <dt>{ROLE_LABELS[role]}</dt>
                        <dd>{names.map((p) => p.fullName).join(', ')}</dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Tổng quan trong ngày cho Admin (UC.2.3). */
export default function Dashboard() {
  useDocumentTitle('Tổng quan');
  const { data, loading, error, reload } = useAsync(() => api.get('/admin/dashboard'), []);
  const queue = useAsync(() => api.get('/staff/queue'), []);
  const reloadQueue = queue.reload;
  const duty = useAsync(() => api.get('/staff/duty-roster'), []);
  const reloadDuty = duty.reload;

  // Tự làm mới như trang Hàng đợi, để số liệu hôm nay không bị cũ
  useEffect(() => {
    const t = setInterval(() => {
      reload({ silent: true });
      reloadQueue({ silent: true });
      reloadDuty({ silent: true });
    }, 30_000);
    return () => clearInterval(t);
  }, [reload, reloadQueue, reloadDuty]);

  if (loading) return <Loading />;
  if (error) return <ErrorAlert error={error} />;

  const postTotal = data.posts.published + data.posts.draft + (data.posts.hidden || 0);
  const accountTotal = Object.values(data.accounts).reduce((a, b) => a + b, 0);
  const tiles = [
    ['/noi-bo/lich-trong-ngay', 'calendar', 'Lịch khám hôm nay', data.appointments.active, 'phiếu'],
    ['/noi-bo/benh-nhan', 'clipboard', 'Hồ sơ bệnh nhân', data.patients.total, 'hồ sơ'],
    ['/noi-bo/quan-tri/bai-viet', 'news', 'Bài viết', postTotal, data.posts.draft ? `bài · ${data.posts.draft} nháp` : 'bài'],
    ['/noi-bo/quan-tri/tai-khoan', 'users', 'Tài khoản', accountTotal, 'tài khoản'],
  ];

  return (
    <>
      <div className="db-head">
        <h1 className="t-h1">Tổng quan</h1>
        <div className="db-head-actions">
          <Link to="/noi-bo/quan-tri/tai-khoan?them=1" className="t-btn t-btn-ghost">
            <Icon name="userPlus" strokeWidth={1.75} />
            Thêm tài khoản
          </Link>
          <Link to="/noi-bo/quan-tri/bai-viet/moi" className="t-btn t-btn-primary">
            <Icon name="edit" strokeWidth={1.75} />
            Viết bài mới
          </Link>
        </div>
      </div>

      <section aria-labelledby="db-hethong" className="db-system">
        <h2 id="db-hethong" className="t-h2">
          Hệ thống
        </h2>
        <div className="db-tiles">
          {tiles.map(([to, icon, label, value, unit]) => (
            <Link key={to} to={to} className="db-tile">
              <span className="db-tile-icon">
                <Icon name={icon} size={22} strokeWidth={1.75} />
              </span>
              <span className="db-tile-label">{label}</span>
              <span className="db-tile-value">
                {value} <small>{unit}</small>
              </span>
              <Icon name="chevronRight" size={20} className="db-tile-go" />
            </Link>
          ))}
        </div>
      </section>

      <TodayStats appointments={data.appointments} />

      <div className="db-row">
        {queue.data && <QueueNow queue={queue.data} />}
        <Slots slots={(queue.data || data.queue)?.slotMap} />
      </div>

      {duty.data && <DutyToday roster={duty.data} />}

      {data.drafts.length > 0 && (
        <section className="db-panel" aria-labelledby="db-nhap">
          <div className="db-panel-head">
            <h2 id="db-nhap" className="t-h2">
              Bài viết bản nháp
            </h2>
            <Link to="/noi-bo/quan-tri/bai-viet" className="db-link">
              Quản lý bài viết
            </Link>
          </div>
          <ul className="a-drafts">
            {data.drafts.map((p) => (
              <li key={p.id}>
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                  <p className="db-draft-title">{p.title}</p>
                  <p className="t-text">
                    {p.categoryLabel} · lưu lần cuối {clock(p.updatedAt)}, {fmtDate(p.updatedAt)}
                  </p>
                </div>
                <Link to={`/noi-bo/quan-tri/bai-viet/${p.id}`} className="t-btn t-btn-ghost" style={{ padding: '0 20px' }}>
                  Sửa và công khai
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
