import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * Mã vạch Code 128 (SVG) của một chuỗi, dùng cho mã phiếu khám để quầy tiếp nhận quét check-in.
 * Chỉ để máy đọc: trình đọc màn hình bỏ qua, nơi dùng phải in mã dạng chữ ngay bên cạnh.
 */
export function Barcode({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && value) {
      JsBarcode(ref.current, value, { format: 'CODE128', displayValue: false, margin: 22, background: '#ffffff', lineColor: '#000000', width: 2, height: 80 });
      // Mã vạch 1D chỉ cần đúng tỉ lệ bề ngang giữa các vạch: cho co ngang theo khung mà giữ chiều cao (đặt trong CSS)
      ref.current.setAttribute('preserveAspectRatio', 'none');
    }
  }, [value]);
  return <svg ref={ref} aria-hidden="true" focusable="false" />;
}
