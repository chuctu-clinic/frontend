# Sắp xếp bảng Lịch trong ngày: Mới nhất / Theo giờ khám

## Vì sao

Mentor yêu cầu: sau khi bệnh nhân tự đặt hoặc tiếp tân đặt hộ, phiếu mới phải hiện ở đầu bảng cho dễ thấy. Tiếp tân cũng muốn người vừa check-in hiện lên đầu. Đồng thời vẫn cần xem được bảng theo giờ khám như trước.

## Cách đã cân nhắc

- A. Luôn xếp theo hoạt động gần nhất: đáp ứng mentor nhưng mất hẳn cách xem theo giờ khám.
- B. Giữ xếp theo giờ khám, chỉ tô sáng dòng vừa thao tác: không đúng yêu cầu, và phiếu bệnh nhân tự đặt online không được tô.
- **C. (Đã chọn)** Thêm nút gạt "Mới nhất / Theo giờ khám", mặc định Mới nhất.

## Thiết kế

**Thứ tự nhóm trạng thái** (tab "Tất cả", cả hai cách xếp), từ trên xuống:
1. Chưa đến (BOOKED) + Đã check-in (CHECKED_IN), trộn chung
2. Đang khám, điều trị (IN_PROGRESS)
3. Đã hoàn thành (COMPLETED)
4. Đã huỷ (CANCELLED), luôn cuối

**Trong mỗi nhóm:**
- Mới nhất: mốc = giờ muộn nhất trong `createdAt`, `checkin.checkInTime`, `cancelledAt`; mốc mới nhất ở trên.
- Theo giờ khám: `slotStart` tăng dần (giữ thứ tự server trả về làm thứ tự phụ).

**Giao diện:** nút gạt hai lựa chọn ở dòng nhãn "Lịch khám … — N lượt", phía bên phải, ngay trên hàng bộ lọc trạng thái (hàng bộ lọc đã kín 6 nút).

**Quyết định của người làm (đã báo người dùng):**
- Tab "Đã check-in" giữ thứ tự hàng chờ (`queueNo`) và ẩn nút gạt.
- Các tab một trạng thái khác dùng nút gạt, không cần chia nhóm.
- Đổi cách xếp thì về trang 1. Chuyển ngày giữ cách xếp đang chọn. Tải lại trang thì về Mới nhất (không lưu vào URL).
- Chỉ sửa frontend (`staff/pages/staff/DailySchedule.jsx` + CSS `t-`); backend đã trả đủ dữ liệu.

## Không làm

- Tự tải lại bảng định kỳ (phiếu đặt online chỉ hiện khi tải lại trang hoặc chuyển ngày).
- Thay đổi API hay thứ tự server trả về.
