import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { authenticationRequest } from '../api';
import useDeadline from '../hooks/useDeadline';

export default function VerificationForm({ challenge, onComplete, onCancel, allowRemember = false, authenticated = false }) {
  const [method, setMethod] = useState(challenge.method);
  const [code, setCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [destination, setDestination] = useState(challenge.destination);
  const [emailCodeLength, setEmailCodeLength] = useState(challenge.method === 'email' ? challenge.codeLength : undefined);
  const [expiresAt, setExpiresAt] = useState(challenge.expiresAt);
  const [resendAt, setResendAt] = useState(challenge.resendAt);
  const [retryAt, setRetryAt] = useState(0);
  const [ended, setEnded] = useState(false);
  const pending = useRef(false);
  const emailRequested = useRef(challenge.method === 'email');
  const controller = useRef(null);
  const input = useRef(null);
  const remaining = useDeadline(expiresAt);
  const resendWait = useDeadline(resendAt);
  const retryWait = useDeadline(retryAt);
  const expired = ended || remaining === 0;
  const recovery = method === 'recovery_code';
  const email = method === 'email';
  const digitCount = email ? emailCodeLength : 6;
  const methods = challenge.allowedMethods;

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { input.current?.focus(); }, [method]);
  useEffect(() => { if (!busy && error) input.current?.focus(); }, [busy, error]);

  const reportError = (failure) => {
    if (failure.status === 410 || failure.code === 'verification_challenge_expired') setEnded(true);
    if (failure.status === 429) setRetryAt(Date.now() + (failure.retryAfterSeconds || 60) * 1000);
    setError(failure.message || 'Unable to verify your code. Please try again.');
    setCode('');
    input.current?.focus();
  };

  const verify = async (event) => {
    event.preventDefault();
    if (pending.current || expired || retryWait) return;
    const value = code.trim();
    if (recovery ? !value : !(email && !digitCount ? /^\d{6,8}$/ : new RegExp(`^\\d{${digitCount}}$`)).test(value)) {
      setError(recovery ? 'Enter a recovery code.' : `Enter ${digitCount ? `the ${digitCount}-digit` : 'the'} verification code.`);
      input.current?.focus();
      return;
    }
    pending.current = true;
    setBusy('verify');
    setError('');
    setNotice('');
    controller.current = new AbortController();
    try {
      const result = await authenticationRequest('verify', {
        authenticated, signal: controller.current.signal,
        body: { challengeId: challenge.challengeId, method, code: value,
          rememberBrowser: allowRemember && !recovery && remember },
      });
      if (!controller.current.signal.aborted) await onComplete(result, {
        method, rememberBrowser: allowRemember && !recovery && remember,
      });
    } catch (failure) {
      if (!controller.current.signal.aborted) reportError(failure);
    } finally {
      pending.current = false;
      setBusy('');
    }
  };

  const resend = async (switchToEmail = false) => {
    // A TOTP challenge's initial resend timer must not delay its first email request.
    const firstEmailRequest = switchToEmail && !emailRequested.current;
    if (pending.current || expired || (!firstEmailRequest && resendWait) || retryWait || !methods.includes('email')) return;
    pending.current = true;
    setBusy('resend');
    setError('');
    setNotice('');
    controller.current = new AbortController();
    try {
      const { data } = await authenticationRequest('resend', {
        authenticated, signal: controller.current.signal, body: { challengeId: challenge.challengeId, method: 'email' },
      });
      if (controller.current.signal.aborted) return;
      emailRequested.current = true;
      // A resend may shorten, but must never extend, the original challenge deadline.
      if (Number.isFinite(data?.expiresInSeconds)) setExpiresAt(previous => Math.min(previous, Date.now() + data.expiresInSeconds * 1000));
      setResendAt(Date.now() + Math.max(0, data?.resendAfterSeconds ?? 60) * 1000);
      setCode('');
      if (switchToEmail) {
        setMethod('email');
        setRemember(false);
      }
      if (typeof data?.destination === 'string') setDestination(data.destination);
      if (Number.isInteger(data?.codeLength) && data.codeLength >= 6 && data.codeLength <= 8) setEmailCodeLength(data.codeLength);
      setNotice('A new code has been sent. Use the most recent email.');
      input.current?.focus();
    } catch (failure) {
      if (!controller.current.signal.aborted) reportError(failure);
    } finally {
      pending.current = false;
      setBusy('');
    }
  };

  const changeMethod = value => {
    if (pending.current || expired || retryWait || !methods.includes(value)) return;
    if (value === 'email') {
      resend(true);
      return;
    }
    setMethod(value);
    setCode('');
    setError('');
    setNotice('');
    setRemember(false);
  };

  return <form onSubmit={verify} noValidate aria-busy={Boolean(busy)}>
    <div className="text-center mb-4">
      <span className="avatar avatar-lg bg-primary-lt mb-3" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l8 4v5c0 5-8 9-8 9s-8-4-8-9V7z" /><path d="m9 12 2 2 4-4" /></svg>
      </span>
      <h2 className="h2">{recovery ? 'Use a recovery code' : 'Verify your sign-in'}</h2>
      <p className="text-secondary mb-0" id="verification-description">
        {recovery ? 'Enter one of the recovery codes you saved when setting up your authenticator. Each code can be used once.'
          : email ? <>Enter the verification code sent to {destination ? <strong>{destination}</strong> : 'your email address'}.</>
            : 'Enter the 6-digit code from your authenticator app.'}
      </p>
    </div>
    <fieldset className="border-0 p-0 m-0" disabled={Boolean(busy) || expired}>
      <div className="mb-3">
        <label className="form-label" htmlFor="verification-code">{recovery ? 'Recovery code' : 'Verification code'}</label>
        <input ref={input} id="verification-code" name="verificationCode" type="text"
          className="form-control form-control-lg text-center font-monospace" style={{ letterSpacing: recovery ? '.05em' : '.25em' }}
          autoComplete={recovery ? 'off' : 'one-time-code'} inputMode={recovery ? 'text' : 'numeric'}
          autoCapitalize="none" spellCheck={false} maxLength={recovery ? 128 : (digitCount || 8)}
          aria-describedby="verification-description verification-feedback" aria-invalid={Boolean(error)}
          value={code} onChange={event => { setCode(recovery ? event.target.value : event.target.value.replace(/\D/g, '')); setError(''); }} />
      </div>
      {allowRemember && !recovery && <div className="mb-3">
        <label className="form-check">
          <input className="form-check-input" type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />
          <span className="form-check-label">Remember this browser for 30 days</span>
        </label>
      </div>}
    </fieldset>
    <div id="verification-feedback" aria-live="polite">
      {expired ? <div className="alert alert-warning" role="alert">This verification has expired or is no longer available. Start again to get a new challenge.</div>
        : error && <div className="alert alert-danger" role="alert">{error}</div>}
      {notice && !expired && <div className="alert alert-success" role="status">{notice}</div>}
    </div>
    {!expired && <p className="text-secondary small d-none">Verification expires in {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}.{retryWait > 0 && ` Try again in ${retryWait}s.`}</p>}
    <div className="d-flex gap-2">
      <button type="button" className="btn flex-fill" onClick={onCancel} disabled={Boolean(busy)}>{expired ? 'Start again' : 'Cancel'}</button>
      <button type="submit" className="btn btn-primary flex-fill" disabled={Boolean(busy) || expired || retryWait > 0}>
        {busy === 'verify' ? 'Verifying...' : 'Verify'}
      </button>
    </div>
    {email && !expired && <div className="text-center text-secondary mt-3 small">
      Check your inbox and spam folder.<br />
      <button type="button" className="btn btn-link p-0 mt-1" onClick={() => resend()} disabled={Boolean(busy) || resendWait > 0 || retryWait > 0}>
        {busy === 'resend' ? 'Sending...' : resendWait ? `Resend code in ${resendWait}s` : 'Resend code'}
      </button>
    </div>}
    {methods.length > 1 && !expired && <div className="text-center mt-3">
      {methods.filter(value => value !== method).map(value => <button key={value} type="button" className="btn btn-link d-block mx-auto p-0 mt-1"
        disabled={Boolean(busy) || retryWait > 0 || (value === 'email' && emailRequested.current && resendWait > 0)} onClick={() => changeMethod(value)}>
        {value === 'recovery_code' ? 'Use a recovery code instead' : value === 'totp' ? 'Use my authenticator app'
          : busy === 'resend' ? 'Sending email...' : emailRequested.current && resendWait ? `Use an email code in ${resendWait}s` : 'Use an email code'}
      </button>)}
    </div>}
  </form>;
}

VerificationForm.propTypes = {
  challenge: PropTypes.object.isRequired,
  onComplete: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  allowRemember: PropTypes.bool,
  authenticated: PropTypes.bool,
};
