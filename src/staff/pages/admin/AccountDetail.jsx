import { Link, useLocation, useParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { addDays, fmtDate, fmtTime, GENDERS, ROLE_LABELS, weekday } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { useSession } from '../../../shared/lib/session.jsx';
import { DUTY_SHIFTS } from '../../../shared/domain/constants.js';
import { splitAddress } from '../../../site/components/fields.jsx';
import '../staff/patientDetail.css';
import './admin.css';

// Vai trò có lịch trực (khớp ROSTER_ROLES của server)
const ROSTER_ROLES = ['RECEPTIONIST', 'DOCTOR', 'TECHNICIAN'];
const SHIFTS = ['MORNING', 'AFTERNOON'];

/** "0919770245" → "0919 770 245" */
const fmtPhone = (p) => String(p || '').replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');
const fmtDateTime = (v) => (v ? `${fmtTime(v)} ${fmtDate(v)}` : null);

/** Các ca trực của một người trong tuần này và tuần sau, từ hôm nay trở đi. */
function useUpcomingShifts(userId, enabled) {
  return useAsync(async () => {
    if (!enabled) return null;
    const first = await api.get('/staff/duty-roster');
    const second = await api.get(`/staff/duty-roster?week=${addDays(first.week, 7)}`);
    const out = [];
    for (const d of [...first.days, ...second.days]) {
      if (d.date < first.today) continue;
      for (const shift of SHIFTS) {
        if ((d[shift] || []).some((p) => String(p.id) === String(userId))) out.push({ date: d.date, shift, now: d.date === first.today && shift === first.currentShift });
      }
    }
    return { items: out, today: first.today };
  }, [userId, enabled]);
}

/** Chi tiết một tài khoản (chỉ Admin): mọi thông tin của tài khoản, kèm lịch trực sắp tới nếu là nhân viên có lịch trực. */
export default function AccountDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useSession();
  const { data, error, loading } = useAsync(() => api.get(`/admin/accounts/${id}`), [id]);
  const a = data?.account;
  useDocumentTitle(a ? `${a.fullName} — Chi tiết tài khoản` : 'Chi tiết tài khoản');
  const onRoster = Boolean(a && ROSTER_ROLES.includes(a.role));
  const shifts = useUpcomingShifts(id, onRoster);

  // Mở từ Lịch trực thì nút quay lại về Lịch trực
  const fromRoster = location.state?.from === 'lich-truc';
  const back = fromRoster ? { to: '/noi-bo/lich-truc', label: 'Quay lại lịch trực' } : { to: '/noi-bo/quan-tri/tai-khoan', label: 'Quay lại quản lý tài khoản' };

  const backLink = (
    <Link to={back.to} className="t-back">
      <Icon name="arrowLeft" size={22} />
      {back.label}
    </Link>
  );

  if (loading && !a) return <Loading />;
  if (error || !a)
    return (
      <>
        {backLink}
        <ErrorAlert error={error || { message: 'Không tìm thấy tài khoản.' }} />
      </>
    );

  const isUser = a.role === 'USER';
  // Ngày sinh, giới tính, địa chỉ nhập khi tạo mọi tài khoản trừ Quản trị viên
  const hasProfile = a.role !== 'ADMIN';
  const none = <span className="t-muted">Chưa có</span>;
  const addr = splitAddress(a.address);
  // Cùng các ô, cùng tên và thứ tự như hộp thoại Thêm tài khoản (trừ Quản trị viên: ngày sinh, giới tính, địa chỉ;
  // nội bộ: email và mật khẩu). Mật khẩu chỉ lưu dạng mã hoá nên chỉ cho biết đang dùng mật khẩu tạm hay đã đổi.
  const groups = [
    {
      title: 'Thông tin tài khoản',
      rows: [
        ['Họ và tên', a.fullName],
        [isUser ? 'Số điện thoại' : 'Số điện thoại liên lạc', a.phone ? fmtPhone(a.phone) : none],
        ['Vai trò', ROLE_LABELS[a.role] || a.role],
        ['Email', a.email || none],
        ...(isUser ? [] : [['Mật khẩu', a.mustChangePassword ? 'Mật khẩu tạm, phải đổi ở lần đăng nhập đầu' : 'Đã đổi sang mật khẩu riêng']]),
      ],
    },
    ...(hasProfile
      ? [
          {
            title: isUser ? 'Thông tin hồ sơ' : 'Thông tin cá nhân',
            rows: [
              ['Ngày sinh', a.dob ? fmtDate(a.dob) : none],
              ['Giới tính', GENDERS[a.gender] || none],
              ['Tỉnh / Thành phố', addr.province && a.address ? addr.province : none],
              ['Phường / Xã', addr.ward || none],
              ['Địa chỉ cụ thể', addr.street || none],
            ],
          },
        ]
      : []),
    {
      title: 'Hoạt động',
      rows: [
        ['Trạng thái', a.isActive ? 'Đang hoạt động' : 'Đã khoá, không đăng nhập được'],
        ['Đăng nhập lần cuối', fmtDateTime(a.lastLoginAt) || 'Chưa đăng nhập lần nào'],
        ['Ngày tạo tài khoản', fmtDateTime(a.createdAt) || '—'],
        ['Cập nhật thông tin lần cuối', fmtDateTime(a.infoUpdatedAt) || '—'],
      ],
    },
  ];

  return (
    <>
      {backLink}

      <section className="t-panel t-pd-hero" aria-labelledby="ad-ten">
        <span className="t-avatar t-pd-avatar">
          <Icon name="user" size={40} strokeWidth={1.75} />
        </span>
        <div className="t-pd-id">
          <p className="t-pd-code">Chi tiết tài khoản · {ROLE_LABELS[a.role] || a.role}</p>
          <h1 id="ad-ten" className="t-pd-name">
            {a.fullName}
          </h1>
          <div className="t-pd-chips">
            {a.isActive ? (
              <span className="t-chip t-chip-green t-chip-sm">
                <Icon name="check" size={18} strokeWidth={2.25} />
                Đang hoạt động
              </span>
            ) : (
              <span className="t-chip t-chip-done t-chip-sm">
                <Icon name="lock" size={18} strokeWidth={2.25} />
                Đã khoá
              </span>
            )}
            {String(a.id) === String(user.id) && (
              <span className="t-chip t-chip-done t-chip-sm">
                <Icon name="user" size={18} strokeWidth={2.25} />
                Tài khoản đang đăng nhập
              </span>
            )}
          </div>
        </div>
      </section>

      <div className={onRoster ? 't-pd-grid' : undefined}>
        <div className="ad-groups">
          {groups.map((g, i) => (
            <section key={g.title} aria-labelledby={`ad-g${i}`} className="t-panel" style={{ gap: 14 }}>
              <h2 id={`ad-g${i}`} className="t-h2">
                {g.title}
              </h2>
              <dl className="t-dl t-pd-dl">
                {g.rows.map(([label, value]) => (
                  <div key={label} className="t-dl-row">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        {onRoster && (
          <section aria-labelledby="ad-lt" className="t-panel" style={{ gap: 14 }}>
            <h2 id="ad-lt" className="t-h2">
              Lịch trực sắp tới
            </h2>
            <ErrorAlert error={shifts.error} />
            {shifts.loading && !shifts.data && <Loading />}
            {shifts.data && shifts.data.items.length === 0 && <p className="t-muted">Chưa có ca trực nào trong tuần này và tuần sau.</p>}
            {shifts.data && shifts.data.items.length > 0 && (
              <ul className="ad-shifts">
                {shifts.data.items.map((s) => (
                  <li key={`${s.date}-${s.shift}`} className={s.now ? 'ad-shift is-now' : 'ad-shift'}>
                    {/* Hai dòng: ngày (nhãn Hôm nay bên phải) rồi tên ca, để khung hẹp không làm gãy chữ */}
                    <span className="ad-shift-day">
                      {weekday(s.date)} {fmtDate(s.date).slice(0, 5)}
                    </span>
                    {s.date === shifts.data.today && <small className="ad-shift-badge">Hôm nay</small>}
                    <span className="ad-shift-name">Ca {DUTY_SHIFTS[s.shift].label.toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            )}
            <Link to="/noi-bo/lich-truc" className="t-btn t-btn-ghost">
              <Icon name="clock" size={20} />
              Xem lịch trực
            </Link>
          </section>
        )}
      </div>
    </>
  );
}
