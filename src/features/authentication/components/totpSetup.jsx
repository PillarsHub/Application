import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import QRCode from 'qrcode';
import { authenticationRequest } from '../api';
import useDeadline from '../hooks/useDeadline';

export default function TotpSetup({ enrollment, onComplete, onCancel }) {
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ended, setEnded] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const remaining = useDeadline(enrollment.expiresAt);
  const retryWait = useDeadline(retryAt);
  const expired = ended || remaining === 0;
  const pending = useRef(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(enrollment.otpauthUri, { width: 240, margin: 4, errorCorrectionLevel: 'M' })
      .then(value => { if (active) setQr(value); })
      .catch(() => { if (active) setQrError(true); });
    return () => { active = false; };
  }, [enrollment.otpauthUri]);

  const submit = async event => {
    event.preventDefault();
    if (pending.current || expired || retryWait) return;
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit code from your authenticator app.'); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const { data } = await authenticationRequest('totp/confirm', {
        authenticated: true, signal: controller.current.signal, body: { enrollmentId: enrollment.enrollmentId, code },
      });
      if (!controller.current.signal.aborted) await onComplete(data);
    } catch (failure) {
      if (controller.current.signal.aborted) return;
      setError(failure.message);
      setCode('');
      if (failure.status === 410) setEnded(true);
      if (failure.status === 429) setRetryAt(Date.now() + (failure.retryAfterSeconds || 60) * 1000);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return <form onSubmit={submit} noValidate aria-busy={busy}>
    <h2 className="card-title">{enrollment.replacing ? 'Replace your authenticator' : 'Set up your authenticator'}</h2>
    <ol className="ps-3 text-secondary">
      <li className="mb-2">Open your authenticator app and choose to add an account.</li>
      <li className="mb-2">Scan this QR code, or enter the setup key manually.</li>
      <li>Enter the 6-digit code from the app to finish setup.</li>
    </ol>
    {!expired && <>
      <div className="text-center my-3">
        {qr && <img src={qr} width="240" height="240" alt="Scan this QR code with your authenticator app" className="img-fluid rounded border" />}
        {!qr && !qrError && <p className="text-secondary" role="status">Preparing QR code...</p>}
        {qrError && <p className="text-secondary">Use the setup key below to add your account manually.</p>}
      </div>
      <div className="mb-3">
        <div className="form-label">Setup key</div>
        <code className="d-block p-3 bg-body-tertiary border rounded user-select-all text-break">{enrollment.secret}</code>
        <div className="form-hint mt-1">Keep this key private. It can be used to generate your sign-in codes.</div>
      </div>
      <label className="form-label" htmlFor="setup-code">Authenticator code</label>
      <input id="setup-code" type="text" inputMode="numeric" autoComplete="one-time-code" className="form-control form-control-lg text-center font-monospace mb-3"
        style={{ letterSpacing: '.25em' }} maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} disabled={busy} />
      <p className="text-secondary small">Setup expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}.</p>
    </>}
    {expired ? <div className="alert alert-warning" role="alert">This setup has expired. Cancel and start setup again.</div>
      : error && <div className="alert alert-danger" role="alert">{error}</div>}
    <div className="d-flex flex-wrap gap-2">
      <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel setup</button>
      <button type="submit" className="btn btn-primary" disabled={busy || expired || retryWait > 0}>
        {busy ? 'Confirming...' : retryWait ? `Try again in ${retryWait}s` : 'Confirm authenticator'}
      </button>
    </div>
  </form>;
}

TotpSetup.propTypes = {
  enrollment: PropTypes.object.isRequired,
  onComplete: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
