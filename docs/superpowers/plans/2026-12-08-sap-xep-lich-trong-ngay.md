# Sắp xếp Lịch trong ngày (Mới nhất / Theo giờ khám) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm nút gạt "Mới nhất / Theo giờ khám" cho bảng Lịch trong ngày, mặc định Mới nhất, chia nhóm trạng thái với Đã huỷ cuối cùng.

**Architecture:** Tách logic sắp xếp thành hàm thuần `sortSchedule` trong `src/staff/lib/scheduleSort.js` (test bằng `node --test`), `DailySchedule.jsx` gọi hàm này và hiển thị nút gạt. Backend giữ nguyên.

**Tech Stack:** React 18, Vite, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-sap-xep-lich-trong-ngay-design.md`

## Global Constraints

- Chữ giao diện, chú thích code, tên test bằng tiếng Việt.
- CSS tiền tố `t-` (khu nội bộ), viết trong `src/staff/components/staff.css`.
- Không commit khi người dùng chưa yêu cầu (CLAUDE.md).
- Thứ tự nhóm (tab "Tất cả"): `BOOKED`+`CHECKED_IN` → `IN_PROGRESS` → `COMPLETED` → `CANCELLED`.
- Mốc "Mới nhất" = giờ muộn nhất trong `createdAt`, `checkin?.checkInTime`, `cancelledAt` (chuỗi ISO, có thể null).
- Tab `CHECKED_IN`: giữ thứ tự `checkin.queueNo` tăng dần (null = 999), ẩn nút gạt.

## Review Focus

- Phiếu có `checkInTime` mới hơn `createdAt` (đặt hôm trước, check-in hôm nay) phải xếp theo giờ check-in → test `mốc lấy giờ muộn nhất`.
- Hai phiếu cùng mốc hoặc cùng `slotStart` phải giữ thứ tự server trả về (sort ổn định) → test `cùng giờ khám giữ thứ tự gốc`.
- Phiếu đã hoàn tác check-in (`checkin: null`) rơi về mốc `createdAt`, không lỗi → test `checkin null không lỗi`.
- Chuỗi giờ có thể khác độ chính xác (`...Z` có/không có phần nghìn giây): so sánh bằng `Date.parse`, không so chuỗi → test dùng hai định dạng.
- Đang ở trang 3 rồi đổi cách xếp phải về trang 1 → kiểm bằng tay ở Task 2.

---

### Task 1: Hàm thuần `sortSchedule`

**Files:**
- Create: `src/staff/lib/scheduleSort.js`
- Test: `tests/scheduleSort.test.js`

**Interfaces:**
- Produces:
  - `export const SORT_NEWEST = 'newest'`, `export const SORT_TIME = 'time'`
  - `export function sortSchedule(items: Appointment[], { filter: string, sort: 'newest'|'time' }): Appointment[]` — trả mảng mới, không sửa mảng vào. `items` theo thứ tự server (slotStart tăng dần). `filter` là `'all'` hoặc một mã trạng thái.

- [ ] **Step 1: Viết test hỏng** trong `tests/scheduleSort.test.js` (theo kiểu `tests/publicName.test.js`). Hàm hỗ trợ `ap(id, status, slotStart, createdAt, extra)`. Các test (so sánh `.map(a => a.id)`):
  - `tất cả + mới nhất: chia nhóm, trong nhóm mốc mới nhất trước` — vào: `1 BOOKED 08:00 created 07:00Z`, `2 CHECKED_IN 08:00 created hôm trước, checkInTime 07:30Z`, `3 COMPLETED created 06:00Z`, `4 CANCELLED cancelledAt 07:10Z`, `5 IN_PROGRESS`, `6 CANCELLED cancelledAt 07:20Z`, `7 COMPLETED created 06:30Z` → `[2,1,5,7,3,6,4]` (mọi giờ cùng ngày 2026-12-08).
  - `tất cả + theo giờ khám: chia nhóm, trong nhóm theo slotStart` — nhóm 1 gồm BOOKED 09:00 và CHECKED_IN 08:00 → CHECKED_IN trước.
  - `mốc lấy giờ muộn nhất` — `createdAt 2026-12-07T10:00:00Z`, `checkInTime 2026-12-08T01:00:00.000Z` thắng phiếu `createdAt 2026-12-08T00:30:00Z`.
  - `cùng giờ khám giữ thứ tự gốc` — hai phiếu cùng nhóm, cùng slotStart, sort `time` → giữ thứ tự vào.
  - `checkin null không lỗi` — phiếu BOOKED `checkin: null` xếp theo `createdAt`.
  - `tab Đã check-in theo số thứ tự, bỏ qua sort` — `queueNo` 2, 1, null → `[1, 2, null]` với cả `newest` và `time`.
  - `tab một trạng thái khác chỉ lọc + xếp` — `filter: 'BOOKED'` chỉ trả phiếu BOOKED, theo mốc mới nhất.
  - `không sửa mảng vào`.

- [ ] **Step 2: Chạy test, xác nhận hỏng**
  Run: `npm test` — Expected: FAIL, không tìm thấy module `scheduleSort.js`.

- [ ] **Step 3: Viết `scheduleSort.js`.** Lọc theo `filter` (khác `'all'`). Với `CHECKED_IN`: xếp theo `queueNo ?? 999`. Còn lại: nhóm `{BOOKED:0, CHECKED_IN:0, IN_PROGRESS:1, COMPLETED:2, CANCELLED:3}`, rồi `newest` → mốc giảm dần (`Math.max` các `Date.parse` hợp lệ, thiếu hết thì 0), `time` → `slotStart` tăng dần (so chuỗi `HH:mm`). Dựa vào `Array.prototype.sort` ổn định cho thứ tự phụ.

- [ ] **Step 4: Chạy test, xác nhận qua**
  Run: `npm test` — Expected: mọi test PASS (gồm cả phone, publicName).

### Task 2: Nút gạt và nối vào `DailySchedule.jsx`

**Files:**
- Modify: `src/staff/pages/staff/DailySchedule.jsx` (khối `rows` dòng 112–118, khối nhãn bảng dòng 300–302)
- Modify: `src/staff/components/staff.css` (thêm sau khối dòng 737–742)

**Interfaces:**
- Consumes: `sortSchedule`, `SORT_NEWEST`, `SORT_TIME` từ Task 1.

- [ ] **Step 1: Trạng thái.** `const [sort, setSort] = useState(SORT_NEWEST)`; không đặt lại trong `goDate`. `rows` = lọc từ khoá (giữ nguyên biểu thức `norm(...)`) áp lên `sortSchedule(all, { filter, sort })`; thêm `sort` vào deps của `useMemo`. Xoá dòng sort `queueNo` cũ (đã nằm trong hàm).

- [ ] **Step 2: Nút gạt.** Hàng bộ lọc hiện đã chật (6 nút `flex: 1 1 0`, `nowrap`), nên đặt nút gạt ở **dòng nhãn "Lịch khám … — N lượt"**: bọc nhãn và nút gạt trong `div.t-sorthead` (flex, `justify-content: space-between`, `flex-wrap: wrap`, padding `20px 24px 12px`, nhãn bỏ padding riêng). Nút gạt: `div role="group" aria-label="Cách sắp xếp" className="t-sort"` chứa nhãn "Xếp:" và hai `button.t-filter` có `aria-pressed` — "Mới nhất", "Theo giờ khám". Bấm: `setSort(k); setPage(1)`. Ẩn cả nhóm khi `filter === 'CHECKED_IN'`.

- [ ] **Step 3: CSS.** `.t-sorthead`, `.t-sort` (flex, gap 8px, align center), `.t-sort .t-filter` cỡ như `.t-filters-row .t-filter` (min-height 40px, padding 0 14px, font-size 15px).

- [ ] **Step 4: Build.** Run: `npm run build` — Expected: build xong, không lỗi.

- [ ] **Step 5: Kiểm bằng tay trên trình duyệt** (bản sao ở `127.0.0.1`, theo CLAUDE.md, không đụng `chuctu_demo` của người dùng):
  - Mặc định "Mới nhất" được chọn; đặt hộ một phiếu → phiếu lên dòng đầu.
  - Check-in một phiếu → phiếu lên dòng đầu ở tab Tất cả.
  - Đã huỷ ở cuối, Đã hoàn thành trên nó, Đang khám trên nữa.
  - "Theo giờ khám" → trong nhóm xếp theo giờ.
  - Tab Đã check-in: không có nút gạt, cột Thứ tự 1, 2, 3…
  - Ở trang 2 đổi cách xếp → về trang 1. Chuyển ngày → giữ cách xếp.
  - Màn hình hẹp (thẻ trên điện thoại): nút gạt xuống dòng, không tràn.
