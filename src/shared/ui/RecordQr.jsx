import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Đường dẫn trang chi tiết hồ sơ khám bệnh mà mã QR trỏ tới (cùng origin với trang đang mở). */
export function recordUrl(patientId) {
  return `${window.location.origin}/ho-so/${patientId}`;
}

/** Các bước xem hồ sơ bằng mã QR, in cạnh mã trên phiếu kết quả khám. */
const STEPS = [
  'Mở camera hoặc Zalo trên điện thoại, quét mã QR này rồi bấm vào đường dẫn hiện ra để mở trang hồ sơ trên website phòng khám.',
  'Đăng nhập bằng số điện thoại của tài khoản đã đặt lịch khám, nhập mã xác nhận gửi qua tin nhắn.',
  'Xem toàn bộ hồ sơ: thông tin cá nhân, tiền sử bệnh và kết quả các lần khám.',
];

/**
 * Mã QR mở trang chi tiết hồ sơ khám bệnh (/ho-so/:id). Người quét phải đăng nhập đúng tài khoản chủ hồ sơ mới xem được.
 * Hình chỉ để máy đọc: trình đọc màn hình bỏ qua, chữ bên cạnh là chữ thường.
 * `steps`: hiện hướng dẫn từng bước bên cạnh mã (dùng trên phiếu kết quả khám).
 */
export function RecordQr({ patientId, className = '', steps = false }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let alive = true;
    if (patientId) {
      QRCode.toString(recordUrl(patientId), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((s) => {
        if (alive) setSvg(s);
      });
    }
    return () => {
      alive = false;
    };
  }, [patientId]);
  if (!patientId) return null;
  const img = <div className="record-qr-img" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
  if (steps) {
    return (
      <figure className={`record-qr record-qr-guide ${className}`}>
        {img}
        <figcaption>
          <p className="record-qr-title">Hướng dẫn xem hồ sơ khám bệnh trên điện thoại</p>
          <ol>
            {STEPS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className={`record-qr ${className}`}>
      {img}
      <figcaption>Quét mã để xem hồ sơ khám bệnh</figcaption>
    </figure>
  );
}
