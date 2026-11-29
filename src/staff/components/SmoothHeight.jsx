import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Khung co giãn chiều cao theo nội dung bên trong, để hộp thoại không giật khi một phần nội dung đổi (kết quả tìm hồ sơ,
 * các ô theo vai trò). Đang co giãn thì cắt phần tràn, xong thì bỏ để viền focus không bị cắt. CSS: .t-grow trong staff.css.
 * `className`/`style` áp cho khối nội dung bên trong (ví dụ để xếp các ô cách nhau).
 */
export function SmoothHeight({ children, className, style }) {
  const inner = useRef(null);
  const [height, setHeight] = useState(0);
  const [moving, setMoving] = useState(false);
  useLayoutEffect(() => {
    const el = inner.current;
    setHeight(el.offsetHeight);
    const ro = new ResizeObserver(() => {
      setHeight((h) => {
        const next = el.offsetHeight;
        if (next !== h && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) setMoving(true);
        return next;
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`t-grow ${moving ? 'moving' : ''}`} style={{ height }} onTransitionEnd={(e) => e.target === e.currentTarget && setMoving(false)}>
      <div ref={inner} className={className} style={{ display: 'flow-root', ...style }}>
        {children}
      </div>
    </div>
  );
}
