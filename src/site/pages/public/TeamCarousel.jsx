import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { StaffAvatar } from './StaffAvatar.jsx';

/** Số thẻ chép thêm ở mỗi đầu: bằng số thẻ hiện nhiều nhất cùng lúc (3 trên màn rộng, xem --per-view trong info.css). */
const CLONES = 3;

/**
 * Băng chuyền "Những người làm việc ở phòng khám": hiện 3 người (2 trên máy bảng, 1 trên điện thoại), mũi tên trái/phải cuộn
 * từng người. Cuộn vòng liên tục: đầu và cuối băng có bản sao, trượt qua người cuối là sang người đầu theo cùng chiều; trượt
 * xong mới nhảy (không hiệu ứng) về đúng vị trí thật nên người xem không thấy băng tua ngược.
 */
export function TeamCarousel({ team }) {
  const n = team.length;
  const slides = [...team.slice(-CLONES), ...team, ...team.slice(0, CLONES)];
  const [index, setIndex] = useState(CLONES);
  const [animate, setAnimate] = useState(true);
  const busy = useRef(false);
  const reduce = useRef(false);

  useEffect(() => {
    reduce.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  // Ra khỏi vùng thật thì nhảy về bản thật tương ứng, không hiệu ứng
  const settle = useCallback(
    (i) => {
      busy.current = false;
      if (i >= CLONES + n || i < CLONES) {
        setAnimate(false);
        setIndex(i >= CLONES + n ? i - n : i + n);
      }
    },
    [n],
  );

  // Bật lại hiệu ứng sau khi đã nhảy (đợi trình duyệt vẽ vị trí mới)
  useEffect(() => {
    if (animate) return undefined;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
    return () => cancelAnimationFrame(id);
  }, [animate]);

  const go = (step) => {
    if (busy.current) return;
    const next = index + step;
    setIndex(next);
    if (reduce.current) settle(next);
    else busy.current = true;
  };

  const current = (((index - CLONES) % n) + n) % n;

  return (
    <div className="i-team" role="region" aria-roledescription="băng chuyền" aria-label="Những người làm việc ở phòng khám">
      <button type="button" className="i-team-arrow i-team-prev" onClick={() => go(-1)} aria-label="Xem người trước">
        <Icon name="chevronLeft" size={26} strokeWidth={2} />
      </button>
      <div className="i-team-viewport">
        <ul
          className="i-team-track"
          style={{ '--i': index, transition: animate && !reduce.current ? undefined : 'none' }}
          onTransitionEnd={(e) => e.target === e.currentTarget && settle(index)}
        >
          {slides.map(([name, role, variant], k) => {
            const clone = k < CLONES || k >= CLONES + n;
            return (
              <li key={k} className="i-team-slide" aria-hidden={clone || undefined} inert={clone ? '' : undefined}>
                <article className="i-person">
                  <StaffAvatar variant={variant} />
                  <div>
                    <h3>{name}</h3>
                    <p>{role}</p>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      </div>
      <button type="button" className="i-team-arrow i-team-next" onClick={() => go(1)} aria-label="Xem người tiếp theo">
        <Icon name="chevronRight" size={26} strokeWidth={2} />
      </button>
      <p className="sr-only" aria-live="polite">
        Đang xem từ người thứ {current + 1} trong {n} người.
      </p>
    </div>
  );
}
