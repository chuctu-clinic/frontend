import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { ErrorAlert, Loading } from '../../../shared/ui/ui.jsx';
import { api } from '../../../shared/lib/api.js';
import { shortTime } from '../../../shared/lib/format.js';
import { useAsync, useDismiss, useDocumentTitle, useMenuPlacement } from '../../../shared/lib/hooks.js';
import { clock } from '../../components/visit/VisitSummary.jsx';
import { arrival, waitingGroups } from '../../lib/arrival.js';
import { SlotMap } from '../../components/SlotMap.jsx';
import { CancelDialog } from '../../components/appointments/StatusDialogs.jsx';
import { NoticeDialog } from '../../components/dialogs.jsx';
import { can, useSession } from '../../../shared/lib/session.jsx';
import { TransferDialog, useStaffOptions } from '../../components/StaffSelect.jsx';

const ageOf = (birthYear) => (birthYear ? `${new Date().getFullYear() - birthYear} tuổi` : null);

/** Nút ⋮ ở cột Thao tác: Đổi bác sĩ, Huỷ phiếu. */
function RowMenu({ w, open, onToggle, onTransfer, onCancel }) {
  const ref = useDismiss(open, onToggle);
  const { menuRef, up } = useMenuPlacement(open, ref);
  const name = w.patient?.fullName;
  return (
    <div className="t-menu-wrap" ref={ref}>
      <button type="button" className="t-kebab" aria-haspopup="menu" aria-expanded={open} aria-label={`Thao tác cho ${name}`} onClick={onToggle}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="12" cy="19" r="2" />
        </svg>
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label={`Thao tác cho ${name}`} className={`t-menu ${up ? 'up' : 'down'}`} style={{ width: 220 }}>
          <button type="button" role="menuitem" className="t-menu-item" onClick={onTransfer}>
            <Icon name="refresh" size={22} />
            Đổi bác sĩ
          </button>
          <button type="button" role="menuitem" className="t-menu-item danger" onClick={onCancel}>
            <Icon name="x" size={22} />
            Huỷ phiếu
          </button>
        </div>
      )}
    </div>
  );
}

/** Tên bác sĩ được giao, kèm nhãn khi bác sĩ không trực ca hiện tại (hết ca hay nghỉ): tiếp tân đổi người trước khi gọi khám. */
function DoctorCell({ v, offShift }) {
  if (!v.doctorName) return <span className="t-td-sub">Chưa giao bác sĩ</span>;
  return (
    <>
      <span className="t-td-name">{v.doctorName}</span>
      {offShift(v.doctorId) && <span className="hd-off">Không trực ca này</span>}
    </>
  );
}

/** Bảng chờ khám: nhóm có hẹn đúng giờ đứng trước, trong mỗi nhóm ai check-in trước đứng trước. */
function WaitingTable({ waiting, onCancel, onTransfer, offShift }) {
  const groups = waitingGroups(waiting);
  const [menu, setMenu] = useState(null);

  if (waiting.length === 0) return <p className="t-dashed">Chưa có ai đang chờ khám.</p>;

  return (
    <section aria-label="Danh sách chờ khám" className="t-card" style={{ overflow: 'hidden' }}>
      <div className="t-scroll">
        <div role="table" aria-label="Danh sách chờ khám" className={`t-table hd-table ${onCancel ? 'hd-actions' : ''}`}>
          <div role="row" className="t-tr t-thead">
            <div role="columnheader" className="t-th t-c">
              STT
            </div>
            <div role="columnheader" className="t-th">
              Bệnh nhân
            </div>
            <div role="columnheader" className="t-th">
              Mã phiếu khám
            </div>
            <div role="columnheader" className="t-th t-c">
              Giờ hẹn
            </div>
            <div role="columnheader" className="t-th t-c">
              Check-in
            </div>
            <div role="columnheader" className="t-th t-c">
              Loại
            </div>
            <div role="columnheader" className="t-th">
              Bác sĩ
            </div>
            {onCancel && (
              <div role="columnheader" className="t-th t-c">
                Thao tác
              </div>
            )}
          </div>
          {groups.map(([label, list, offset, tone]) => (
            <div role="rowgroup" key={label} className="t-tbody">
              <div role="row" className={`hd-group ${tone}`}>
                <div role="cell">
                  {label} · {list.length}
                </div>
              </div>
              {list.map((w, i) => {
                const no = offset + i + 1;
                const [kind, kindTone] = arrival(w);
                const age = ageOf(w.patient?.birthYear);
                return (
                  <div role="row" key={w.id} className={`t-tr ${no === 1 ? 'hd-next' : ''}`}>
                    <div role="cell" className="t-td t-c">
                      <span className={`hd-no ${tone}`}>{no}</span>
                    </div>
                    <div role="cell" className="t-td">
                      <span className="t-td-name">
                        {w.patient?.fullName}
                        {age && <span className="hd-age"> · {age}</span>}
                      </span>
                      {w.patient?.patientCode && <span className="t-td-sub">{w.patient.patientCode}</span>}
                    </div>
                    <div role="cell" className="t-td">
                      <span className="t-td-code">{w.ticketCode}</span>
                    </div>
                    <div role="cell" className="t-td t-c hd-num">
                      {w.source === 'COUNTER' ? '—' : shortTime(w.slotStart)}
                    </div>
                    <div role="cell" className="t-td t-c hd-num">
                      {clock(w.checkInTime)}
                    </div>
                    <div role="cell" className="t-td t-c">
                      <span className={`hd-kind ${kindTone}`}>{kind}</span>
                    </div>
                    <div role="cell" className="t-td">
                      <DoctorCell v={w} offShift={offShift} />
                    </div>
                    {onCancel && (
                      <div role="cell" className="t-td t-c" style={menu === w.id ? { position: 'relative', zIndex: 30 } : undefined}>
                        <RowMenu
                          w={w}
                          open={menu === w.id}
                          onToggle={() => setMenu((m) => (m === w.id ? null : w.id))}
                          onTransfer={() => {
                            setMenu(null);
                            onTransfer(w);
                          }}
                          onCancel={() => {
                            setMenu(null);
                            onCancel(w);
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Hàng đợi: những người đã check-in đang chờ bác sĩ gọi vào khám. Tiếp tân huỷ được phiếu ở đây; mời khám nằm ở trang Khám bệnh. */
export default function Queue() {
  useDocumentTitle('Hàng đợi');
  const { meta, user } = useSession();
  // Chỉ Tiếp tân (và Admin) huỷ được phiếu; bác sĩ, kỹ thuật viên xem hàng đợi thì không có cột Thao tác
  const canCancel = can(user, 'RECEPTIONIST');
  const { data, loading, error, reload, setData } = useAsync(() => api.get('/staff/queue'), []);
  const [cancelling, setCancelling] = useState(null);
  const [notice, setNotice] = useState(null);
  const [transferring, setTransferring] = useState(null);
  // Bác sĩ đang trực ca hiện tại: ca đã xếp lịch mà bác sĩ được giao không có trong ca thì gắn nhãn để tiếp tân đổi người
  const doctors = useStaffOptions('DOCTOR');
  const offShift = (id) => Boolean(id) && doctors.scheduled && !doctors.items.some((d) => d.value === id);

  // Hộp huỷ phiếu dùng dạng phiếu khám: dựng từ lượt check-in đang chờ
  const openCancel = (w) =>
    setCancelling({
      id: w.appointmentId,
      ticketCode: w.ticketCode,
      slotStart: w.slotStart,
      slotDate: data.date,
      serviceLabel: meta?.serviceTypes?.find((s) => s.value === w.serviceType)?.label,
      patient: w.patient,
      status: 'CHECKED_IN',
    });

  useEffect(() => {
    const t = setInterval(() => {
      reload({ silent: true });
      doctors.reload({ silent: true });
    }, 15_000);
    return () => clearInterval(t);
  }, [reload, doctors.reload]);

  return (
    <>
      <div className="t-pagehead">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h1 className="t-h1" style={{ margin: 0 }}>
              Hàng đợi
            </h1>
            {data && <span className="t-count sand">{data.waiting.length} người</span>}
            <Link
              to="/noi-bo/man-hinh-cho"
              target="_blank"
              rel="noopener"
              className="t-btn t-btn-icon hd-open"
              aria-label="Mở màn hình chờ (tab mới)"
              title="Mở màn hình chờ"
            >
              <Icon name="external" strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </div>

      {notice && <NoticeDialog onClose={() => setNotice(null)}>{notice}</NoticeDialog>}
      <ErrorAlert error={error} />
      {loading && !data && <Loading />}
      {data && <WaitingTable waiting={data.waiting} onCancel={canCancel ? openCancel : null} onTransfer={setTransferring} offShift={offShift} />}
      {data && <SlotMap slots={data.slotMap} headingId="hd-slotmap" />}
      {transferring && (
        <TransferDialog
          title="Đổi bác sĩ"
          role="DOCTOR"
          field="doctorId"
          url={`/staff/checkins/${transferring.id}/doctor`}
          summary={[
            ['Bệnh nhân', transferring.patient?.fullName, transferring.patient?.patientCode],
            ['Mã phiếu khám', transferring.ticketCode],
          ]}
          current={transferring.doctorId}
          currentName={transferring.doctorName}
          onClose={() => setTransferring(null)}
          onDone={(state) => {
            setTransferring(null);
            setData(state);
          }}
        />
      )}
      {cancelling && (
        <CancelDialog
          appt={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(message) => {
            setCancelling(null);
            setNotice(message);
            reload({ silent: true });
          }}
        />
      )}
    </>
  );
}
