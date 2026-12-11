import { useEffect } from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { StaffLayout } from './components/StaffLayout.jsx';
import { Empty, Loading } from '../shared/ui/ui.jsx';
import { can, isAdmin, isStaff, useSession } from '../shared/lib/session.jsx';

import StaffLogin from './pages/auth/StaffLogin.jsx';
import { homeFor } from './lib/home.js';
import { useDocumentTitle } from '../shared/lib/hooks.js';
import ChangePassword from './pages/auth/ChangePassword.jsx';

import DailySchedule from './pages/staff/DailySchedule.jsx';
import Queue from './pages/staff/Queue.jsx';
import QueueDisplay from './pages/staff/QueueDisplay.jsx';
import Patients from './pages/staff/Patients.jsx';
import PatientDetail from './pages/staff/PatientDetail.jsx';
import RecordForm from './pages/staff/RecordForm.jsx';
import DoctorQueue from './pages/staff/DoctorQueue.jsx';
import ExamForm from './pages/staff/ExamForm.jsx';
import TreatmentRoom from './pages/staff/TreatmentRoom.jsx';
import AccountInfo from './pages/staff/AccountInfo.jsx';
import DutyRoster from './pages/staff/DutyRoster.jsx';

import Dashboard from './pages/admin/Dashboard.jsx';
import Accounts from './pages/admin/Accounts.jsx';
import AccountDetail from './pages/admin/AccountDetail.jsx';
import Posts from './pages/admin/Posts.jsx';
import PostEditor from './pages/admin/PostEditor.jsx';
import PostPreview from './pages/admin/PostPreview.jsx';

// Khu tiếp tân và Admin, nằm dưới route "/noi-bo/*". Đường dẫn trong Routes bên dưới tính từ /noi-bo,
// còn liên kết (Link, Navigate, navigate) luôn ghi đủ "/noi-bo/…".

/** Chỉ hỗ trợ trải nghiệm: quyền thật luôn được Backend kiểm tra. {@code roles}: các vai trò được vào (Admin luôn được). */
function RequireStaff({ admin, roles, children }) {
  const { user, loading } = useSession();
  if (loading) return <Loading />;
  if (!isStaff(user)) return <Navigate to="/noi-bo/dang-nhap" replace />;
  if (user.mustChangePassword) return <Navigate to="/noi-bo/doi-mat-khau" replace />;
  if (admin && !isAdmin(user)) return <Navigate to={homeFor(user)} replace />;
  if (roles && !can(user, ...roles)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

const only = (roles, element) => <RequireStaff roles={roles}>{element}</RequireStaff>;

/** Đường dẫn cũ /dat-ho: mở hộp thoại Thêm lịch khám ở Lịch trong ngày. */
/** Đường dẫn không có trong khu nội bộ: tiêu đề tab cũng báo không tìm thấy. */
function NotFound() {
  useDocumentTitle('Không tìm thấy trang');
  return <Empty title="Không tìm thấy trang">Đường dẫn này không có trong khu vực nội bộ.</Empty>;
}

function CounterBookingRedirect() {
  const [params] = useSearchParams();
  const pid = params.get('benh-nhan');
  return <Navigate to={pid ? `/noi-bo/lich-trong-ngay?dat=${pid}` : '/noi-bo/lich-trong-ngay?them=1'} replace />;
}

/** /noi-bo/ chuyển tới trang đầu tiên hợp với vai trò, hoặc trang đăng nhập. */
function Start() {
  const { user, loading } = useSession();
  if (loading) return <Loading />;
  return <Navigate to={isStaff(user) ? homeFor(user) : '/noi-bo/dang-nhap'} replace />;
}

/** Khu nội bộ không cho máy tìm kiếm lập chỉ mục (thêm thẻ khi vào khu, gỡ khi rời đi). */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

/** Khu nội bộ dùng logo khiên làm favicon (đổi khi vào khu, trả lại favicon chung khi rời đi). */
function useStaffFavicon() {
  useEffect(() => {
    const link = document.querySelector('link[rel="icon"]');
    if (!link) return undefined;
    const prev = link.getAttribute('href');
    link.setAttribute('href', `${import.meta.env.BASE_URL}logo-admin-64.png`);
    return () => link.setAttribute('href', prev);
  }, []);
}

export default function StaffApp() {
  useNoIndex();
  useStaffFavicon();
  return (
    <Routes>
      <Route index element={<Start />} />
      <Route path="dang-nhap" element={<StaffLogin />} />
      <Route path="doi-mat-khau" element={<ChangePassword />} />

      <Route element={<RequireStaff><StaffLayout /></RequireStaff>}>
        <Route path="lich-trong-ngay" element={only(['RECEPTIONIST'], <DailySchedule />)} />
        <Route path="dat-ho" element={only(['RECEPTIONIST'], <CounterBookingRedirect />)} />
        <Route path="hang-doi" element={<Queue />} />
        <Route path="kham-benh" element={only(['DOCTOR'], <DoctorQueue />)} />
        <Route path="kham-benh/:checkinId" element={only(['DOCTOR'], <ExamForm />)} />
        <Route path="dieu-tri" element={only(['TECHNICIAN'], <TreatmentRoom />)} />
        <Route path="benh-nhan" element={only(['RECEPTIONIST', 'DOCTOR'], <Patients />)} />
        <Route path="benh-nhan/:id" element={<PatientDetail />} />
        <Route path="phieu-kham/:appointmentId/ket-qua" element={<RecordForm />} />
        <Route path="lich-truc" element={<DutyRoster />} />
        <Route path="tai-khoan" element={<AccountInfo />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route element={<RequireStaff admin><StaffLayout /></RequireStaff>}>
        <Route path="quan-tri" element={<Dashboard />} />
        <Route path="quan-tri/tai-khoan" element={<Accounts />} />
        <Route path="quan-tri/tai-khoan/:id" element={<AccountDetail />} />
        <Route path="quan-tri/bai-viet" element={<Posts />} />
        <Route path="quan-tri/bai-viet/moi" element={<PostEditor />} />
        <Route path="quan-tri/bai-viet/:id" element={<PostEditor />} />
      </Route>

      {/* Màn hình hàng đợi chiếu lên TV phòng chờ: toàn trang, không có khung nội bộ */}
      <Route path="man-hinh-cho" element={<RequireStaff><QueueDisplay /></RequireStaff>} />

      {/* Xem thử bài viết như người đọc: toàn trang, không có khung nội bộ */}
      <Route path="quan-tri/bai-viet/xem-thu" element={<RequireStaff admin><PostPreview /></RequireStaff>} />
      <Route path="quan-tri/bai-viet/:id/xem-thu" element={<RequireStaff admin><PostPreview /></RequireStaff>} />
    </Routes>
  );
}
