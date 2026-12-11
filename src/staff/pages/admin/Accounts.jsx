import { useEffect, useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api, qs } from '../../../shared/lib/api.js';
import { ROLE_LABELS } from '../../../shared/lib/format.js';
import { useSession } from '../../../shared/lib/session.jsx';
import { useAsync, useDismiss, useDocumentTitle, useMenuPlacement } from '../../../shared/lib/hooks.js';
import { TPicker } from '../../components/fields.jsx';
import { Pager } from '../../components/Pager.jsx';
import { NoticeDialog, PlainDialog } from '../../components/dialogs.jsx';
import './admin.css';
import { AccountDialog, ResetPasswordDialog } from './AccountDialogs.jsx';
import { useAdminOtp } from './AdminOtpDialog.jsx';
import { StatusIcon, StatusLegend } from './StatusIcon.jsx';
import { assignedCount } from '../../lib/duty.js';

const PER_PAGE = 10;

export const ROLE_ORDER = ['USER', 'RECEPTIONIST', 'DOCTOR', 'TECHNICIAN', 'ADMIN'];

export const STAFF = ['RECEPTIONIST', 'DOCTOR', 'TECHNICIAN', 'ADMIN'];

const ROLE_ITEMS = ROLE_ORDER.map((r) => ({ value: r, label: ROLE_LABELS[r] }));
// Người dùng (số điện thoại + mã) và nhân viên (email + mật khẩu) là hai loại tài khoản riêng: chỉ đổi qua lại giữa các vai trò nội bộ
const STAFF_ROLE_ITEMS = ROLE_ITEMS.filter((i) => i.value !== 'USER');

/** "0919770245" → "0919 770 245" */
const fmtPhone = (p) => String(p || '').replace(/^(\d{4})(\d{3})(\d+)$/, '$1 $2 $3');

/** Trạng thái tài khoản: dấu tích xanh (hoạt động) hoặc ổ khoá đỏ (đã khoá). */
const ACCOUNT_STATUS = {
  active: { icon: 'checkCircle', tone: 'green', label: 'Đang hoạt động' },
  locked: { icon: 'lock', tone: 'red', label: 'Đã khoá', note: 'Đã khoá, không đăng nhập được' },
};

/**
 * Cảnh báo khi khoá hay đổi vai trò một bác sĩ, kỹ thuật viên đang phụ trách bệnh nhân hôm nay: các bệnh nhân này cần được
 * giao cho người khác. Người đã vào khám hay đã vào chỗ điều trị thì không chuyển được nữa, chỉ Quản trị viên làm tiếp được.
 * account: tài khoản với vai trò trước khi đổi.
 */
function HeldNote({ account, after }) {
  const watched = account.role === 'DOCTOR' || account.role === 'TECHNICIAN';
  const queue = useAsync(() => (watched ? api.get('/staff/queue') : Promise.resolve(null)), [account.id, watched]);
  const n = assignedCount(queue.data, account.id, account.role);
  if (!n) return null;
  const when = after ? 'Bây giờ' : 'Sau khi khoá,';
  const doctor = account.role === 'DOCTOR';
  const mine = (id) => String(id) === String(account.id);
  // Chỉ người còn chờ (chờ khám / chờ chỗ điều trị) mới chuyển được sang người khác
  const waiting = doctor
    ? queue.data.waiting.filter((w) => mine(w.doctorId)).length
    : queue.data.treatmentWaiting.filter((w) => mine(w.technicianId)).length;
  const started = n - waiting;
  return (
    <p className="t-tint-sand" style={{ marginTop: 12 }}>
      {account.fullName} đang phụ trách <strong className="t-strong">{n} bệnh nhân</strong> hôm nay.
      {waiting > 0 &&
        (doctor
          ? ` ${when} tiếp tân cần đổi ${waiting} người đang chờ khám sang bác sĩ khác ở trang Hàng đợi.`
          : ` ${when} bác sĩ cần chuyển ${waiting} người đang chờ điều trị sang kỹ thuật viên khác ở trang Khám bệnh.`)}
      {started > 0 &&
        ` ${started} người đã ${doctor ? 'vào khám' : 'vào chỗ điều trị'} không chuyển được nữa, chỉ Quản trị viên làm tiếp được các lượt này.`}
    </p>
  );
}

function RowMenu({ a, self, open, onToggle, onView, onEdit, onResetPassword, onLock, onUnlock }) {
  const ref = useDismiss(open, onToggle);
  const { menuRef, up } = useMenuPlacement(open, ref);
  return (
    <div className="t-menu-wrap" ref={ref}>
      <button type="button" className="t-kebab" aria-haspopup="menu" aria-expanded={open} aria-label={`Thao tác cho ${a.fullName}`} onClick={onToggle}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label={`Thao tác cho ${a.fullName}`} className={`t-menu ${up ? 'up' : 'down'}`} style={{ width: 240 }}>
          <button type="button" role="menuitem" className="t-menu-item" onClick={onView}>
            <Icon name="eye" size={22} />
            Xem chi tiết
          </button>
          {a.isActive && (
            <button type="button" role="menuitem" className="t-menu-item" onClick={onEdit}>
              <Icon name="edit" size={22} />
              Sửa
            </button>
          )}
          {a.isActive && !self && STAFF.includes(a.role) && (
            <button type="button" role="menuitem" className="t-menu-item" onClick={onResetPassword}>
              <Icon name="lockSoft" size={22} />
              Đặt lại mật khẩu
            </button>
          )}
          {a.isActive && !self && (
            <button type="button" role="menuitem" className="t-menu-item danger" onClick={onLock}>
              <Icon name="lock" size={22} />
              Khoá
            </button>
          )}
          {!a.isActive && (
            <button type="button" role="menuitem" className="t-menu-item green" onClick={onUnlock}>
              <Icon name="unlock" size={22} />
              Mở khoá
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Quản lý tài khoản: tìm, thêm, sửa, đổi vai trò, khoá và mở khoá (UC.8.1 – UC.8.5). */
export default function Accounts() {
  useDocumentTitle('Quản lý tài khoản');
  const { user, setUser } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [menu, setMenu] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  // Đang gửi khoá/mở khoá: chặn bấm hai lần
  const [locking, setLocking] = useState(false);
  const lockTitle = useId();
  const roleTitle = useId();
  // Thao tác trên Quản trị viên khác cần mã gửi tới email người thao tác
  const otp = useAdminOtp();

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  // Lối tắt "Thêm tài khoản" ở trang Tổng quan
  useEffect(() => {
    if (!params.get('them')) return;
    setDialog({ type: 'form' });
    setParams({}, { replace: true });
  }, [params, setParams]);

  const { data, loading, reload } = useAsync(() => api.get(`/admin/accounts${qs({ q: query, role, status, page, limit: PER_PAGE })}`), [query, role, status, page]);
  const all = data ? Object.values(data.roleCounts).reduce((x, y) => x + y, 0) : 0;
  const filtered = Boolean(query || role || status);

  const changeRole = async (a, next) => {
    setError(null);
    setNotice(null);
    try {
      const res = await otp.run((code) => api.put(`/admin/accounts/${a.id}/role`, { role: next, code }));
      // Huỷ ở bước nhập mã: không đổi gì, tải lại để ô vai trò về giá trị cũ
      if (res) setDialog({ type: 'roleOk', account: res.account, before: a });
      reload({ silent: true });
    } catch (err) {
      setError(err);
      reload({ silent: true });
    }
  };

  const setActive = async (a, active) => {
    if (locking) return;
    setMenu(null);
    setError(null);
    setLocking(true);
    try {
      const res = await otp.run((code) => api.post(`/admin/accounts/${a.id}/${active ? 'unlock' : 'lock'}`, code ? { code } : undefined));
      setDialog(null);
      if (!res) return;
      setNotice(
        active
          ? `Đã mở khoá tài khoản ${a.fullName}. Người dùng đăng nhập lại được ngay.`
          : `Đã khoá tài khoản ${a.fullName}. Tài khoản này không đăng nhập được cho tới khi được mở khoá.`,
      );
      reload({ silent: true });
    } catch (err) {
      setError(err);
      setDialog(null);
    } finally {
      setLocking(false);
    }
  };

  return (
    <>
      <div className="t-pagehead" style={{ alignItems: 'center', gap: 20 }}>
        <h1 className="t-h1" style={{ marginBottom: 0 }}>
          Quản lý tài khoản
        </h1>
        <button type="button" className="t-btn t-btn-primary" style={{ padding: '0 26px' }} onClick={() => setDialog({ type: 'form' })}>
          <Icon name="userPlus" strokeWidth={1.75} />
          Thêm tài khoản
        </button>
      </div>

      {notice && <NoticeDialog onClose={() => setNotice(null)}>{notice}</NoticeDialog>}
      <ErrorAlert error={error} />

      <div className="t-card" style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end' }}>
        <div className="t-field" style={{ flex: '999 1 300px' }}>
          <label htmlFor="tk-tim" className="t-label">
            Tìm theo tên hoặc số điện thoại
          </label>
          <input autoComplete="off" id="tk-tim" type="search" className="t-input" placeholder="Nhập để lọc danh sách" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="t-field" style={{ flex: '1 1 200px' }}>
          <label htmlFor="tk-vaitro" className="t-label">
            Vai trò
          </label>
          <TPicker
            id="tk-vaitro"
            value={role}
            onChange={(v) => {
              setRole(v);
              setPage(1);
            }}
            items={[{ value: '', label: 'Tất cả' }, ...ROLE_ITEMS]}
          />
        </div>
        <div className="t-field" style={{ flex: '1 1 200px' }}>
          <label htmlFor="tk-trangthai" className="t-label">
            Trạng thái
          </label>
          <TPicker
            id="tk-trangthai"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            items={[
              { value: '', label: 'Tất cả' },
              { value: 'active', label: ACCOUNT_STATUS.active.label },
              { value: 'locked', label: ACCOUNT_STATUS.locked.label },
            ]}
          />
        </div>
      </div>

      <div className="t-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px 20px', padding: '20px 24px 14px' }}>
          <p className="t-label">
            Tài khoản hệ thống — {data ? (filtered ? `${data.total} trên ${all} tài khoản` : `${all} tài khoản`) : '…'}
          </p>
          {data && (
            <p className="t-muted">
              {data.roleCounts.ADMIN} Quản trị viên · {data.roleCounts.DOCTOR ?? 0} Bác sĩ · {data.roleCounts.TECHNICIAN ?? 0} Kỹ thuật viên ·{' '}
              {data.roleCounts.RECEPTIONIST} Tiếp tân · {data.roleCounts.USER} Người dùng
            </p>
          )}
          {/* Cột Trạng thái chỉ hiện biểu tượng: chú thích ý nghĩa ngay trên bảng */}
          <StatusLegend items={[ACCOUNT_STATUS.active, ACCOUNT_STATUS.locked]} />
        </div>
        {loading && !data && <Loading />}
        {data && data.items.length > 0 && (
          <div className="t-scroll">
            <div role="table" aria-label="Danh sách tài khoản hệ thống" className="t-table a-accounts">
              <div role="row" className="t-tr t-thead" style={{ borderTop: '1px solid var(--line-soft)' }}>
                {['Họ và tên', 'Số điện thoại', 'Email', 'Vai trò', 'Trạng thái', 'Thao tác'].map((h) => (
                  <div key={h} role="columnheader" className="t-th">
                    {h}
                  </div>
                ))}
              </div>
              <div role="rowgroup" className="t-tbody">
                {data.items.map((a) => {
                  const self = a.id === user.id;
                  return (
                    <div key={a.id} role="row" className={`t-tr ${a.isActive ? '' : 'a-tr-locked'}`} style={menu === a.id ? { position: 'relative', zIndex: 30 } : undefined}>
                      <div role="cell" className="t-td">
                        <span className="t-td-name">{a.fullName}</span>
                        {self && <span className="t-td-sub">Tài khoản đang đăng nhập</span>}
                      </div>
                      <div role="cell" className="t-td t-text a-nowrap">
                        {fmtPhone(a.phone)}
                      </div>
                      <div role="cell" className="t-td t-text">
                        {a.email ? (
                          <span className="a-ellipsis" title={a.email}>
                            {a.email}
                          </span>
                        ) : (
                          <span className="t-muted">Chưa có</span>
                        )}
                      </div>
                      <div role="cell" className="t-td">
                        {self || a.role === 'USER' ? (
                          <span style={{ display: 'flex', alignItems: 'center', minHeight: 44, padding: '0 14px', fontWeight: 600, color: 'var(--ink-900)' }}>
                            {ROLE_LABELS[a.role]}
                          </span>
                        ) : (
                          <TPicker
                            id={`vt-${a.id}`}
                            className="a-role-select"
                            aria-label={`Vai trò của ${a.fullName}`}
                            value={a.role}
                            // Chọn lại đúng vai trò đang có thì không làm gì (như <select> trước đây)
                            onChange={(r) => r !== a.role && changeRole(a, r)}
                            items={STAFF_ROLE_ITEMS}
                          />
                        )}
                      </div>
                      <div role="cell" className="t-td a-td-status">
                        <StatusIcon {...ACCOUNT_STATUS[a.isActive ? 'active' : 'locked']} labelled />
                      </div>
                      <div role="cell" className="t-td a-td-action">
                        <RowMenu
                          a={a}
                          self={self}
                          open={menu === a.id}
                          onToggle={() => setMenu((m) => (m === a.id ? null : a.id))}
                          onView={() => {
                            setMenu(null);
                            navigate(`/noi-bo/quan-tri/tai-khoan/${a.id}`);
                          }}
                          onEdit={() => {
                            setMenu(null);
                            setDialog({ type: 'form', account: a });
                          }}
                          onResetPassword={() => {
                            setMenu(null);
                            setDialog({ type: 'resetPw', account: a });
                          }}
                          onLock={() => {
                            setMenu(null);
                            setDialog({ type: 'lock', account: a });
                          }}
                          onUnlock={() => setActive(a, true)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {data && data.items.length === 0 && (
          <div className="t-empty">
            <p>Không tìm thấy tài khoản nào</p>
            <p className="t-text">
              Kiểm tra lại tên, số điện thoại hoặc chọn <strong>Tất cả</strong> ở vai trò và trạng thái.
            </p>
          </div>
        )}
        {data && <Pager page={page} total={data.total} perPage={PER_PAGE} unit="tài khoản" onPage={setPage} />}
      </div>

      {dialog?.type === 'form' && (
        <AccountDialog
          account={dialog.account}
          self={dialog.account?.id === user.id}
          onClose={() => setDialog(null)}
          onSaved={(acc, isAdd) => {
            setDialog(null);
            // Sửa chính tài khoản đang đăng nhập: cập nhật phiên để tên trên thanh đầu đổi ngay
            if (acc.id === user.id) setUser(acc);
            setNotice(
              isAdd
                ? `Đã thêm tài khoản ${acc.fullName} với vai trò ${ROLE_LABELS[acc.role]}. ${
                    STAFF.includes(acc.role) ? 'Tài khoản đăng nhập được ngay bằng email và mật khẩu tạm.' : 'Người dùng đăng nhập bằng số điện thoại và mã xác nhận.'
                  }`
                : `Đã lưu thông tin tài khoản ${acc.fullName}.`,
            );
            reload({ silent: true });
          }}
        />
      )}
      {dialog?.type === 'resetPw' && (
        <ResetPasswordDialog
          account={dialog.account}
          onClose={() => setDialog(null)}
          onDone={() => {
            setNotice(`Đã đặt lại mật khẩu cho ${dialog.account.fullName}. Người này đăng nhập bằng mật khẩu tạm rồi đổi mật khẩu mới.`);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === 'roleOk' && (
        <PlainDialog labelledBy={roleTitle} alert onClose={() => setDialog(null)}>
          <div className="a-modal-head">
            <span className="a-modal-icon">
              <Icon name="shield" size={30} strokeWidth={1.75} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 id={roleTitle} className="t-h2" style={{ marginBottom: 10 }}>
                Đã đổi vai trò thành công
              </h2>
              <p className="t-text">
                Tài khoản <strong className="t-strong">{dialog.account.fullName}</strong> nay có vai trò <strong className="t-strong">{ROLE_LABELS[dialog.account.role]}</strong>.
              </p>
              {dialog.before && dialog.before.role !== dialog.account.role && <HeldNote account={dialog.before} after />}
            </div>
          </div>
          <div className="a-modal-actions">
            <button type="button" className="t-btn t-btn-primary" style={{ padding: '0 32px' }} onClick={() => setDialog(null)}>
              Đóng
            </button>
          </div>
        </PlainDialog>
      )}
      {dialog?.type === 'lock' && (
        <PlainDialog labelledBy={lockTitle} width={600} onClose={() => setDialog(null)}>
          <div className="a-modal-head">
            <span className="a-modal-icon red">
              <Icon name="lock" size={30} strokeWidth={1.75} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 id={lockTitle} className="t-h2" style={{ marginBottom: 10 }}>
                Khoá tài khoản {dialog.account.fullName}?
              </h2>
              <p className="t-text">
                Tài khoản sẽ <strong style={{ color: 'var(--alert-700)' }}>không đăng nhập được</strong> cho đến khi được mở khoá. Các phiếu khám đã đặt vẫn giữ nguyên. Quản trị
                viên có thể mở khoá lại bất cứ lúc nào.
              </p>
              <HeldNote account={dialog.account} />
            </div>
          </div>
          <div className="a-modal-actions">
            <button type="button" className="t-btn t-btn-ghost" style={{ padding: '0 28px' }} onClick={() => setDialog(null)}>
              Quay lại
            </button>
            <button type="button" className="t-btn t-btn-danger" style={{ padding: '0 28px' }} disabled={locking} onClick={() => setActive(dialog.account, false)}>
              <Icon name="lock" />
              Khoá tài khoản
            </button>
          </div>
        </PlainDialog>
      )}
      {otp.dialog}
    </>
  );
}
