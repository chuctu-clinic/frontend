import { useEffect, useRef, useState } from 'react';
import { TDialog } from '../../components/dialogs.jsx';
import { FieldError } from '../../components/fields.jsx';

/** Lỗi về mã (sai, hết hạn, của thao tác khác, gửi lại quá sớm) báo ngay trong hộp; lỗi khác trả về cho nơi gọi. */
const isCodeError = (err) => String(err?.code || '').startsWith('CODE_') || err?.status === 429;

/**
 * Hộp nhập mã khi thao tác trên tài khoản Quản trị viên khác: server gửi mã tới email của người đang thao tác.
 * send(code) gửi lại đúng request kèm mã; send(undefined) xin mã mới. Cùng kiểu với hộp xác minh email ở trang Tài khoản.
 */
export function AdminOtpDialog({ sent: first, send, onDone, onFail, onClose }) {
  const [sent, setSent] = useState(first);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [wait, setWait] = useState(first.resendAfterSeconds ?? 60);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      const res = await send(undefined);
      if (res?.otpRequired) {
        setSent(res);
        setCode('');
        setWait(res.resendAfterSeconds ?? 60);
      } else onDone(res);
    } catch (err) {
      if (isCodeError(err)) setError(err.message);
      else onFail(err);
    } finally {
      setResending(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    if (code.length !== 6) return setError('Mã gồm 6 chữ số. Vui lòng nhập đủ 6 số.');
    setPending(true);
    setError(null);
    try {
      const res = await send(code);
      if (res?.otpRequired) {
        setSent(res);
        setCode('');
        setPending(false);
      } else onDone(res);
    } catch (err) {
      setPending(false);
      if (isCodeError(err)) setError(err.message);
      else onFail(err);
    }
  };

  return (
    <TDialog title="Xác nhận thao tác" width={520} onClose={onClose}>
      <form className="t-dialog-body" onSubmit={verify} noValidate>
        <p className="t-otp-lead">
          Thao tác trên tài khoản Quản trị viên cần xác nhận. Hệ thống vừa gửi mã 6 số tới <strong>{sent.email}</strong>.
        </p>
        {sent.devCode && (
          <p className="t-tint-green">
            Chưa nối dịch vụ gửi email, mã xác nhận là <strong className="mono">{sent.devCode}</strong>.
          </p>
        )}
        <div className="t-field">
          <label htmlFor="qt-otp-ma" className="t-label">
            Mã xác nhận (6 số)
          </label>
          <input
            id="qt-otp-ma"
            className="t-input t-otp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            pattern="[0-9]*"
            placeholder="······"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            aria-invalid={error ? 'true' : 'false'}
            aria-describedby={error ? 'qt-otp-loi' : undefined}
          />
          <FieldError id="qt-otp-loi">{error}</FieldError>
        </div>
        <div className="t-otp-resend">
          <span>
            {wait > 0 ? (
              <>
                Gửi lại mã sau <strong>{wait} giây</strong>
              </>
            ) : (
              'Chưa nhận được mã?'
            )}
          </span>
          <button type="button" className="t-btn t-btn-ghost" onClick={resend} disabled={wait > 0 || resending || pending}>
            Gửi lại mã
          </button>
        </div>
        <button type="submit" className="t-btn t-btn-primary t-btn-lg t-btn-full" disabled={pending} aria-busy={pending || undefined}>
          Xác nhận
        </button>
        <button type="button" className="t-btn t-btn-ghost t-btn-lg t-btn-full" onClick={onClose}>
          Huỷ
        </button>
      </form>
    </TDialog>
  );
}

/**
 * Bọc một request ghi trên tài khoản: run(send) gọi send(undefined); nếu server đòi mã thì mở hộp nhập mã và chờ.
 * Trả về phản hồi cuối cùng, hoặc null nếu cô chú bấm Huỷ. Lỗi không phải lỗi mã thì ném ra như gọi api bình thường.
 */
export function useAdminOtp() {
  const [state, setState] = useState(null);
  const pending = useRef(null);

  // Trang bị gỡ khi hộp mã đang mở: coi như Huỷ để nơi gọi không chờ mãi
  useEffect(
    () => () => {
      pending.current?.resolve(null);
      pending.current = null;
    },
    [],
  );

  const run = async (send) => {
    const res = await send(undefined);
    if (!res?.otpRequired) return res;
    return new Promise((resolve, reject) => {
      pending.current = { resolve, reject };
      setState({ sent: res, send });
    });
  };

  const finish = (fn) => (value) => {
    const p = pending.current;
    pending.current = null;
    setState(null);
    p?.[fn](value);
  };

  const dialog = state && (
    <AdminOtpDialog sent={state.sent} send={state.send} onDone={finish('resolve')} onFail={finish('reject')} onClose={() => finish('resolve')(null)} />
  );
  return { run, dialog };
}
