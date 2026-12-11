import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui/Icon.jsx';
import { api } from '../../../shared/lib/api.js';
import { fmtTime, todayVN } from '../../../shared/lib/format.js';
import { useDocumentTitle } from '../../../shared/lib/hooks.js';
import { longDay } from '../../components/appointments/time.js';
import { publicName } from '../../lib/publicName.js';
import './queueDisplay.css';

// Màn hình hàng đợi chiếu lên TV ở phòng chờ: chỉ xem, tự làm mới, không có thao tác nào.
// Mở từ trang Hàng đợi trên máy tiếp tân (phiên đăng nhập nội bộ), kéo cửa sổ sang màn hình thứ hai rồi bật toàn màn hình.

const POLL_MS = 5_000;
const HIGHLIGHT_MS = 10_000;

/** Màn hình chiếu công khai: không hiện họ tên đầy đủ, chỉ tên che bớt ("N. V. An"). */
const displayName = publicName;

/** Tên dài thì thu nhỏ chữ ô lớn một bậc để vẫn hiện trọn, không cắt. */
const callSize = (name) => (name.length > 26 ? 'xl' : name.length > 18 ? 'lg' : '');

/**
 * Người bác sĩ vừa mời vào khám. Chỉ lời mời vào khám mới lên ô lớn và kêu chuông; vào chỗ điều trị thì không thông báo
 * trên màn hình, để người chờ (nhiều người lớn tuổi) không nhầm lời mời của người khác là của mình.
 */
function latestCalled(data) {
  let best = null;
  for (const v of data.examining || []) {
    if (v.examStartedAt && (!best || new Date(v.examStartedAt) > new Date(best.at))) best = { ...v, at: v.examStartedAt };
  }
  return best;
}

/** Tiếng "ting – tong" bằng Web Audio, không cần file âm thanh. */
function chime(ctx) {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  [
    [880, 0],
    [660, 0.45],
  ].forEach(([freq, at]) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(0.4, now + at + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + at);
    osc.stop(now + at + 1.2);
  });
}

/**
 * Lượt tiếp theo: một hàng chờ khám chung, số thứ tự khớp Lịch trong ngày. Viết cho người lớn tuổi đọc từ xa: chữ to, không nhãn
 * phụ, chỉ người kế tiếp được làm nổi. Đo chiều cao thật của danh sách để biết vừa bao nhiêu dòng: không dòng nào bị che mất,
 * ai chưa hiện được thì cộng vào dòng tổng.
 */
function NextBoard({ data }) {
  const waiting = data ? data.waiting : [];
  const listRef = useRef(null);
  const [fit, setFit] = useState(1);
  const [resized, setResized] = useState(0);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setResized((n) => n + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [waiting.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const el = listRef.current;
    const li = el?.querySelector('li');
    if (!li) return;
    const gap = parseFloat(getComputedStyle(el).rowGap) || 0;
    setFit(Math.max(1, Math.floor((el.clientHeight + gap + 0.5) / (li.offsetHeight + gap))));
  }, [waiting.length, resized]);

  const visible = waiting.slice(0, fit);
  const hidden = data ? Math.max(0, data.waitingCount - visible.length) : 0;

  return (
    <section className="qd-right">
      <p className="qd-label dark">Lượt tiếp theo</p>
      {data && waiting.length === 0 && <p className="qd-empty">Hiện chưa có ai đang chờ</p>}
      {waiting.length > 0 && (
        <ol className="qd-next" ref={listRef}>
          {visible.map((w, i) => (
            <li key={w.id} className={i === 0 ? 'first' : ''}>
              <span className="qd-no">{i + 1}</span>
              <span className="qd-next-name">{displayName(w.patient?.fullName)}</span>
              {i === 0 && <span className="qd-soon">Sắp đến lượt</span>}
            </li>
          ))}
        </ol>
      )}
      <p className="qd-total">
        {data ? (
          hidden > 0 ? (
            <>
              Và <strong>{hidden}</strong> người nữa đang chờ
            </>
          ) : (
            <>
              Đang chờ: <strong>{data.waitingCount}</strong> người
            </>
          )
        ) : (
          'Đang tải hàng đợi…'
        )}
      </p>
    </section>
  );
}

export default function QueueDisplay() {
  useDocumentTitle('Màn hình hàng đợi');
  const [data, setData] = useState(null);
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [flash, setFlash] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [idle, setIdle] = useState(false);
  const [isFull, setIsFull] = useState(() => Boolean(document.fullscreenElement));
  const audioRef = useRef(null);
  const lastCallRef = useRef(undefined);

  // Làm mới hàng đợi; lỗi mạng thì giữ dữ liệu cũ và báo nhỏ ở góc
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const next = await api.get('/staff/queue');
        if (!alive) return;
        setData(next);
        setOffline(false);
      } catch {
        if (alive) setOffline(true);
      }
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  // Đồng hồ
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1_000);
    return () => clearInterval(t);
  }, []);

  // Có người mới được mời: nhấp nháy và kêu chuông (lần nạp đầu thì không)
  const called = data ? latestCalled(data) : null;
  const callKey = called ? `${called.id}@${called.at}` : null;
  useEffect(() => {
    if (!data) return undefined;
    const prev = lastCallRef.current;
    lastCallRef.current = callKey;
    if (prev === undefined || !callKey || prev === callKey) return undefined;
    setFlash(true);
    chime(audioRef.current);
    const t = setTimeout(() => setFlash(false), HIGHLIGHT_MS);
    return () => clearTimeout(t);
  }, [callKey, data]);

  // Giữ màn hình luôn sáng (trình duyệt hỗ trợ thì dùng)
  useEffect(() => {
    let lock = null;
    const request = async () => {
      try {
        lock = await navigator.wakeLock?.request('screen');
      } catch {
        /* không hỗ trợ hoặc bị từ chối: bỏ qua */
      }
    };
    request();
    const onVisible = () => document.visibilityState === 'visible' && request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release?.().catch(() => {});
    };
  }, []);

  // Biểu tượng toàn màn hình đổi theo trạng thái (kể cả khi thoát bằng phím Esc)
  useEffect(() => {
    const onChange = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // Ẩn con trỏ chuột khi không động tới
  useEffect(() => {
    let t = setTimeout(() => setIdle(true), 4_000);
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 4_000);
    };
    window.addEventListener('mousemove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const enableSound = async () => {
    try {
      if (!audioRef.current) audioRef.current = new (window.AudioContext || window.webkitAudioContext)();
      await audioRef.current.resume();
      setSoundOn(true);
      chime(audioRef.current);
    } catch {
      setSoundOn(false);
    }
  };

  const toggleSound = () => {
    if (soundOn) {
      audioRef.current?.suspend();
      setSoundOn(false);
    } else enableSound();
  };

  const fullscreen = async () => {
    if (!soundOn) enableSound();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* trình duyệt không cho: bỏ qua */
    }
  };

  return (
    <div className={`qd ${idle ? 'idle' : ''}`}>
      <header className="qd-head">
        <div className="qd-brand">
          <img src={`${import.meta.env.BASE_URL}logo-192.png`} alt="" />
          <div>
            <p className="qd-brand-sub">Phòng chẩn trị Y học cổ truyền từ thiện</p>
            <p className="qd-brand-name">Chúc Từ</p>
          </div>
        </div>
        <div className="qd-head-right">
          <div className="qd-clock">
            <p className="qd-time">{fmtTime(now)}</p>
            <p className="qd-date">{longDay(todayVN())}</p>
          </div>
          <div className="qd-controls">
            <button type="button" onClick={toggleSound} aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'} title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}>
              <Icon name={soundOn ? 'volume' : 'volumeOff'} strokeWidth={1.75} />
            </button>
            <button type="button" onClick={fullscreen} aria-label={isFull ? 'Thoát toàn màn hình' : 'Toàn màn hình'} title={isFull ? 'Thoát toàn màn hình' : 'Toàn màn hình'}>
              <Icon name={isFull ? 'minimize' : 'maximize'} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main className="qd-main">
        <section className="qd-left">
          <div className={`qd-call ${flash ? 'flash' : ''} ${called ? '' : 'none'}`} aria-live="assertive">
            <p className="qd-label">Đang mời vào khám</p>
            {called ? (
              <>
                <p className={`qd-call-name ${callSize(displayName(called.patient?.fullName))}`}>{displayName(called.patient?.fullName)}</p>
                <p className="qd-call-seat">
                  Xin mời vào <strong>phòng khám{called.doctorName ? ` — Bác sĩ ${called.doctorName}` : ''}</strong>
                </p>
              </>
            ) : (
              <p className="qd-call-wait">Bác sĩ sẽ mời lượt tiếp theo trong ít phút</p>
            )}
          </div>

          {/* Chỉ để xem, không thông báo: người vào thì tên hiện dần, người ra thì chỗ trở về Trống */}
          {data?.seats?.length > 0 && (
            <div className="qd-seats-wrap">
              <p className="qd-label dark small">Đang điều trị</p>
              <ul className="qd-seats">
                {data.seats.map((s) => (
                  <li key={s.seatNo} className={`qd-seat ${s.empty ? 'empty' : ''}`}>
                    <span className="qd-seat-no">Chỗ {s.seatNo}</span>
                    {/* key đổi theo người ngồi nên mỗi lần đổi người, tên được dựng lại và chạy hiệu ứng hiện dần */}
                    <span key={s.empty ? 'trong' : s.id} className="qd-seat-name">
                      {s.empty ? 'Trống' : displayName(s.patient?.fullName)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <NextBoard data={data} />
      </main>

      <footer className="qd-foot">
        <div className="qd-marquee">
          <span>
            Cô chú vui lòng ngồi chờ, khi màn hình hiện tên mình xin mời vào phòng khám · Người có phiếu đặt trước và đến đúng khung giờ được xếp lên trước · Cần hỗ trợ xin
            hỏi quầy tiếp tân
          </span>
        </div>
      </footer>

      {offline && <p className="qd-offline">Mất kết nối, đang thử lại…</p>}
    </div>
  );
}
