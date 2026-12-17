import React, { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { authenticationRequest, verificationChallenge } from '../api';
import useDeadline from '../hooks/useDeadline';
import VerificationForm from './verificationForm';

export default function ReauthenticationForm({ action, onVerified, onCancel }) {
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const retryWait = useDeadline(retryAt);
  const pending = useRef(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  const submit = async event => {
    event.preventDefault();
    if (pending.current || retryWait) return;
    if (!password) { setError('Enter your current password.'); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const { data, status } = await authenticationRequest('reauthenticate', {
        authenticated: true, signal: controller.current.signal, body: { password, action },
      });
      if (controller.current.signal.aborted) return;
      if (status !== 202) throw new Error('Unable to start security verification. Please try again.');
      setChallenge(verificationChallenge(data));
      setPassword('');
    } catch (failure) {
      if (controller.current.signal.aborted) return;
      setError(failure.status === 401 ? 'Your password or session is invalid. Try again or sign in again.' : failure.message);
      if (failure.status === 429) setRetryAt(Date.now() + (failure.retryAfterSeconds || 60) * 1000);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  if (challenge) return <VerificationForm key={challenge.challengeId} authenticated challenge={challenge} onCancel={onCancel}
    onComplete={async ({ data, status }) => {
      if (status !== 200 || data?.status !== 'reauthenticated' || !data?.reauthToken) {
        throw new Error('Security verification was not completed. Please start again.');
      }
      await onVerified(data.reauthToken);
    }} />;

  return <form onSubmit={submit} aria-busy={busy}>
    <h2 className="card-title">Confirm it&apos;s you</h2>
    <p className="text-secondary">Enter your current password, then verify your account to change this security setting.</p>
    <div className="mb-3">
      <label className="form-label" htmlFor="security-current-password">Current password</label>
      <input id="security-current-password" type="password" autoComplete="current-password" className="form-control" autoFocus
        value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
    </div>
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    <div className="d-flex gap-2">
      <button type="button" className="btn" onClick={onCancel} disabled={busy}>Cancel</button>
      <button type="submit" className="btn btn-primary" disabled={busy || retryWait > 0}>
        {busy ? 'Continuing...' : retryWait ? `Try again in ${retryWait}s` : 'Continue'}
      </button>
    </div>
  </form>;
}

ReauthenticationForm.propTypes = {
  action: PropTypes.string.isRequired,
  onVerified: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
