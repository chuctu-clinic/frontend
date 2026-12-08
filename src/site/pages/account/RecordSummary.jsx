import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { RecordQr } from '../../../shared/ui/RecordQr.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { fmtDate, fmtTime, weekday } from '../../../shared/lib/format.js';
import { useAsync, useDocumentTitle } from '../../../shared/lib/hooks.js';
import { useSession } from '../../../shared/lib/session.jsx';
import { GENDERS, RELATIONSHIPS, TREATMENT_KINDS } from '../../../shared/domain/constants.js';
import { HistoryList } from './ResultSheet.jsx';
import { ProfileDeleteDialog } from './ProfileDialogs.jsx';
import '../auth/auth.css';
import './account.css';
import './records.css';
import './recordSummary.css';

// Chi tiết hồ sơ khám bệnh: mở từ nút Chi tiết ở trang Hồ sơ khám bệnh hoặc từ mã QR của hồ sơ.

const dobText = (p) => (p?.dob ? fmtDate(String(p.dob).slice(0, 10)) : p?.birthYear ? `Năm ${p.birthYear}` : null);
const withUnit = (value, unit) => (value ? `${value} ${unit}` : null);

/** Một nhóm dòng thông tin; dòng trống bị bỏ, cả nhóm trống thì không hiện. */
function Block({ title, rows }) {
  const shown = rows.filter(([, value]) => value != null && value !== '');
  if (shown.length === 0) return null;
  return (
    <div className="hs-block">
      <h4>{title}</h4>
      <dl className="r-grid">
        {shown.map(([label, value, full]) => (
          <div key={label} className={full ? 'r-full' : ''}>
            <dt>{label}</dt>
            <dd className={full ? 'r-text' : ''}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Visit({ visit, open }) {
  const c = visit.checkin || {};
  const notes = visit.treatmentNotes || {};
  const kinds = (c.treatmentKinds || []).map((k) => TREATMENT_KINDS[k] || k).join(', ');
  return (
    <details className="hs-visit" open={open}>
      <summary>
        <span className="hs-visit-date">
          {weekday(visit.visitDate)}, {fmtDate(visit.visitDate)}
        </span>
        <span className="hs-visit-dx">{visit.diagnosis}</span>
      </summary>
      <div className="hs-visit-body">
        <Block
          title="Tiếp nhận"
          rows={[
            ['Giờ tiếp nhận', c.checkInTime ? fmtTime(c.checkInTime) : null],
            ['Dịch vụ', visit.appointment?.serviceLabel],
            ['Mã phiếu khám', visit.appointment?.ticketCode],
          ]}
        />
        <Block
          title="Khám lâm sàng"
          rows={[
            ['Triệu chứng', c.symptoms, true],
            ['Mạch', withUnit(c.prelimPulse, 'lần/phút')],
            ['Huyết áp', withUnit(c.prelimBloodPressure, 'mmHg')],
            ['Chẩn đoán sơ bộ', c.prelimDiagnosis, true],
          ]}
        />
        <Block
          title="Chỉ định điều trị"
          rows={[
            ['Loại điều trị', kinds],
            ['Nội dung chỉ định', c.treatmentOrder, true],
            ['Khác', c.treatmentOther, true],
          ]}
        />
        <Block
          title="Quá trình điều trị"
          rows={[
            ['Kỹ thuật viên', visit.technicianName],
            ['Châm cứu', c.reportAcupuncture, true],
            ['Xoa bóp — bấm huyệt', c.reportAcupressure, true],
            ['Vật lý trị liệu', c.reportPhysio, true],
            ['Khác', c.reportOther, true],
            ['Ghi chú', c.reportNote, true],
          ]}
        />
        <Block
          title="Kết luận của bác sĩ"
          rows={[
            ['Chẩn đoán', visit.diagnosis, true],
            ['Mạch', withUnit(visit.pulse, 'lần/phút')],
            ['Huyết áp', withUnit(visit.bloodPressure, 'mmHg')],
            ['Châm cứu', notes.acupuncture, true],
            ['Xoa bóp — bấm huyệt', notes.acupressure, true],
            ['Vật lý trị liệu', notes.physio, true],
            ['Khác', notes.other, true],
            ['Bác sĩ', visit.doctorName],
          ]}
        />
        <Block
          title="Lời dặn"
          rows={[
            ['Lời khuyên của bác sĩ', visit.advice, true],
            ['Hẹn tái khám', visit.followUpDate ? `${weekday(visit.followUpDate)}, ${fmtDate(visit.followUpDate)}` : null],
          ]}
        />
      </div>
    </details>
  );
}

export default function RecordSummary() {
  const { id } = useParams();
  useDocumentTitle('Chi tiết hồ sơ khám bệnh');
  const { data, loading, error } = useAsync(() => api.get(`/me/patients/${id}/summary`), [id]);
  const { logout } = useSession();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  // Lỗi thì không hiện dữ liệu cũ còn giữ của hồ sơ trước
  const p = error ? null : data?.patient;
  const notFound = error?.status === 404;
  const switchAccount = async () => {
    await logout();
    navigate(`/dang-nhap?tiep=${encodeURIComponent(`/ho-so/${id}`)}`, { replace: true });
  };

  return (
    <div className="k-page a-vars">
      <div className="k-crumbs">
        <nav aria-label="Đường dẫn">
          <Link to="/">Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <Link to="/tai-khoan/ho-so">Hồ sơ khám bệnh</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Chi tiết hồ sơ khám bệnh</span>
        </nav>
      </div>

      <section className="k-main">
        <div className="k-wrap">
          {loading && <Loading />}
          {error && <ErrorAlert error={error} />}
          {notFound && (
            <div className="hs-other">
              <p>
                Hồ sơ này có thể thuộc tài khoản khác. Cô chú đăng nhập bằng số điện thoại của tài khoản đã đặt lịch cho hồ sơ này
                để xem.
              </p>
              <button type="button" className="a-btn-primary" onClick={switchAccount}>
                Đăng nhập tài khoản khác
              </button>
            </div>
          )}
          {p && (
            <>
              <div className="k-head-row">
                <div>
                  <h1 className="k-h1">Chi tiết hồ sơ khám bệnh</h1>
                  <p className="k-lead">
                    Hồ sơ của <strong>{p.fullName}</strong> (mã bệnh nhân {p.patientCode}): thông tin hành chính, tiền sử bệnh và các
                    lần khám đã có kết quả.
                  </p>
                </div>
                <div className="hs-actions">
                  {p.relationship !== 'BAN_THAN' && (
                    <button type="button" className="a-btn-danger-ghost" onClick={() => setDeleting(true)}>
                      <Icon name="trash" size={22} strokeWidth={1.75} />
                      Xoá hồ sơ
                    </button>
                  )}
                  {!p.isLocked && (
                    <Link to={`/tai-khoan/ho-so/${p.id}`} className="a-btn-primary k-btn">
                      <Icon name="edit" size={22} strokeWidth={1.75} />
                      Sửa hồ sơ
                    </Link>
                  )}
                </div>
              </div>

              {p.isLocked && (
                <p className="k-locked">
                  <Icon name="lock" size={22} strokeWidth={1.75} />
                  Hồ sơ đang bị phòng khám khoá: không đặt lịch và không sửa được. Lịch sử khám vẫn xem được.
                </p>
              )}

              <section className="r-sheet" aria-labelledby="hs-hc">
                <div className="r-sheet-body">
                  <section className="hs-info">
                    <div className="hs-info-main">
                      <h2 id="hs-hc" className="hs-h">Thông tin hành chính</h2>
                      <dl className="r-grid">
                        {[
                          ['Mã bệnh nhân', p.patientCode],
                          ['Họ và tên', p.fullName],
                          ['Ngày sinh', dobText(p)],
                          ['Giới tính', GENDERS[p.gender]],
                          ['Quan hệ với cô chú', RELATIONSHIPS[p.relationship]],
                          ['Số điện thoại', p.phone],
                          ['Số căn cước', p.nationalId],
                          ['Email', p.email],
                          ['Địa chỉ', p.address],
                          ['Ngày lập hồ sơ', p.createdAt && fmtDate(p.createdAt)],
                        ]
                          .filter(([, v]) => v)
                          .map(([label, value]) => (
                            <div key={label}>
                              <dt>{label}</dt>
                              <dd>{value}</dd>
                            </div>
                          ))}
                      </dl>
                    </div>
                    <RecordQr patientId={p.id} className="hs-qr" />
                  </section>

                  <section aria-labelledby="hs-ts">
                    <h2 id="hs-ts" className="hs-h">Tiền sử bệnh</h2>
                    {data.medicalHistory ? <HistoryList text={data.medicalHistory} /> : <p className="r-muted">Chưa ghi nhận.</p>}
                  </section>
                </div>
              </section>

              <section aria-labelledby="hs-ls" className="hs-history">
                <h2 id="hs-ls">Lịch sử khám ({data.visits.length} lần)</h2>
                {data.visits.length === 0 ? (
                  <p className="r-muted">Chưa có lần khám nào.</p>
                ) : (
                  data.visits.map((v, i) => <Visit key={v.id} visit={v} open={i === 0} />)
                )}
              </section>
            </>
          )}
        </div>
      </section>

      {deleting && p && (
        <ProfileDeleteDialog profile={p} onClose={() => setDeleting(false)} onDeleted={() => navigate('/tai-khoan/ho-so', { replace: true })} />
      )}
    </div>
  );
}
