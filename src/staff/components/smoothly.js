import { flushSync } from 'react-dom';

/**
 * Đổi nội dung hộp thoại một cách mượt: khung hộp thoại co giãn theo chiều cao mới, nội dung mờ dần (View Transitions,
 * staff.css). Trình duyệt không hỗ trợ hoặc người dùng bật giảm chuyển động thì đổi ngay.
 */
export function smoothly(update) {
  const dialog = document.querySelector('.t-dialog[aria-modal="true"]');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!dialog || !document.startViewTransition || reduce) {
    update();
    return;
  }
  const root = document.documentElement;
  dialog.classList.add('t-vt');
  root.classList.add('t-vt-active');
  document.startViewTransition(() => flushSync(update)).finished.finally(() => {
    dialog.classList.remove('t-vt');
    root.classList.remove('t-vt-active');
  });
}
