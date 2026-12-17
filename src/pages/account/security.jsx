import React, { useCallback, useEffect, useRef, useState } from 'react';
import PageHeader from '../../components/pageHeader';
import { authenticationRequest } from '../../features/authentication/api';
import ReauthenticationForm from '../../features/authentication/components/reauthenticationForm';
import TotpSetup from '../../features/authentication/components/totpSetup';
import RecoveryCodes from '../../features/authentication/components/recoveryCodes';
import { GetUser } from '../../features/authentication/hooks/useToken';
import { forgetTrustedBrowser, getTrustedBrowserToken } from '../../features/authentication/trustedBrowser';

// Re-enable the account security section when recovery-code API support is ready.
const SHOW_RECOVERY_CODES_SECTION = false;

function getRecoveryCodes(data) {
  if (!Array.isArray(data?.recoveryCodes) || !data.recoveryCodes.length
    || !data.recoveryCodes.every(code => typeof code === 'string' && code.length > 0)) return null;
  return data.recoveryCodes;
}

export default function Security() {
  const [security, setSecurity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [action, setAction] = useState(null);
  const [enrollment, setEnrollment] = useState(null);
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [forgetAll, setForgetAll] = useState(false);
  const pending = useRef(false);
  const controller = useRef(null);
  const mounted = useRef(true);

  const loadSecurity = useCallback(async signal => {
    const username = GetUser()?.username;
    const trustedBrowserToken = getTrustedBrowserToken(username);
    const { data } = await authenticationRequest('security', { method: 'GET', authenticated: true, trustedBrowserToken, signal });
    if (!data || typeof data.totpEnabled !== 'boolean') throw new Error('Unable to load your account security settings.');
    if (!signal?.aborted && mounted.current) {
      if (!data.currentBrowserTrusted) forgetTrustedBrowser(username);
      setSecurity({ ...data, currentBrowserTrusted: Boolean(trustedBrowserToken && data.currentBrowserTrusted) });
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const initialController = new AbortController();
    loadSecurity(initialController.signal)
      .catch(failure => { if (!initialController.signal.aborted) setError(failure.message); })
      .finally(() => { if (!initialController.signal.aborted) setLoading(false); });
    return () => { mounted.current = false; initialController.abort(); controller.current?.abort(); };
  }, [loadSecurity]);

  const refresh = async () => {
    if (pending.current) return;
    setError('');
    setLoading(true);
    pending.current = true;
    controller.current = new AbortController();
    try { await loadSecurity(controller.current.signal); }
    catch (failure) { if (!controller.current.signal.aborted) setError(failure.message); }
    finally { pending.current = false; if (mounted.current) setLoading(false); }
  };

  const start = nextAction => {
    setNotice('');
    setError('');
    setForgetAll(false);
    setAction(nextAction);
  };

  const finishSecurityAction = async reauthToken => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    controller.current = new AbortController();
    try {
      const path = action === 'totp_setup' ? 'totp/setup'
        : action === 'totp_disable' ? 'totp/disable' : 'recovery-codes/regenerate';
      const { data } = await authenticationRequest(path, {
        authenticated: true, signal: controller.current.signal, body: { reauthToken },
      });
      if (!mounted.current || controller.current.signal.aborted) return;
      setAction(null);
      if (action === 'totp_setup') {
        if (!data?.enrollmentId || !data?.secret || typeof data?.otpauthUri !== 'string'
          || !data.otpauthUri.startsWith('otpauth://totp/') || !Number.isFinite(data.expiresInSeconds) || data.expiresInSeconds <= 0) {
          throw new Error('Unable to start authenticator setup. Please try again.');
        }
        setEnrollment({ ...data, replacing: security.totpEnabled, expiresAt: Date.now() + data.expiresInSeconds * 1000 });
      } else if (action === 'totp_disable') {
        forgetTrustedBrowser(GetUser()?.username);
        setSecurity(previous => ({ ...previous, totpEnabled: false, loginVerificationMethod: 'email', recoveryCodesRemaining: 0, currentBrowserTrusted: false }));
        setNotice('Authenticator removed. Future sign-ins will use email verification. Remembered browsers have been revoked.');
      } else {
        const recoveryCodes = getRecoveryCodes(data);
        if (!recoveryCodes) throw new Error('Recovery codes were regenerated, but could not be displayed. Generate another set before signing out.');
        setCodes(recoveryCodes);
        setSecurity(previous => ({ ...previous, recoveryCodesRemaining: recoveryCodes.length }));
      }
    } catch (failure) {
      if (!mounted.current || controller.current.signal.aborted) return;
      // Verification grants are single use. A failed mutation starts with fresh verification.
      setAction(null);
      setError(failure.message);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const confirmEnrollment = async data => {
    forgetTrustedBrowser(GetUser()?.username);
    setEnrollment(null);
    const recoveryCodes = getRecoveryCodes(data);
    setSecurity(previous => ({ ...previous, totpEnabled: true, loginVerificationMethod: 'totp',
      currentBrowserTrusted: false, recoveryCodesRemaining: recoveryCodes?.length ?? 0 }));
    if (recoveryCodes) setCodes(recoveryCodes);
    else setError('Authenticator enabled, but recovery codes could not be displayed. Generate recovery codes before signing out.');
    setNotice('Your authenticator is enabled. Remembered browsers have been revoked.');
  };

  const forget = async all => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    controller.current = new AbortController();
    try {
      const username = GetUser()?.username;
      await authenticationRequest(all ? 'trusted-browsers' : 'trusted-browser', {
        method: 'DELETE', authenticated: true, signal: controller.current.signal,
        trustedBrowserToken: all ? undefined : getTrustedBrowserToken(username),
      });
      if (!mounted.current || controller.current.signal.aborted) return;
      forgetTrustedBrowser(username);
      setSecurity(previous => ({ ...previous, currentBrowserTrusted: false }));
      setForgetAll(false);
      setNotice(all ? 'All remembered browsers have been forgotten. Verification will be required at the next sign-in.'
        : 'This browser has been forgotten. Verification will be required at the next sign-in.');
    } catch (failure) {
      if (!controller.current.signal.aborted && mounted.current) setError(failure.message);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const working = Boolean(action || enrollment || codes);

  return <PageHeader title="Account security" preTitle="My account">
    <div className="container-xl">
      <div className="row g-3">
        <div className="col-lg-8 col-xl-7">
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          {notice && !codes && <div className="alert alert-success" role="status">{notice}</div>}
          {loading && <div className="card card-body" role="status">Loading security settings...</div>}
          {!loading && !security && <button className="btn btn-primary" onClick={refresh}>Try again</button>}
          {!loading && security && <>
            {working ? <div className="card"><div className="card-body p-sm-4" aria-busy={busy}>
              {action && <>
                <div className="alert alert-info">
                  {action === 'totp_disable' ? 'Removing your authenticator switches sign-in verification back to email and revokes remembered browsers.'
                    : action === 'recovery_codes_regenerate' ? 'Generating new recovery codes immediately replaces all previous codes.'
                      : security.totpEnabled ? 'Your existing authenticator stays active until you confirm the replacement.'
                        : 'Add an authenticator app to verify sign-ins without waiting for email.'}
                </div>
                <ReauthenticationForm action={action} onVerified={finishSecurityAction} onCancel={() => setAction(null)} />
              </>}
              {enrollment && <TotpSetup enrollment={enrollment} onComplete={confirmEnrollment} onCancel={() => setEnrollment(null)} />}
              {codes && <RecoveryCodes codes={codes} onDone={() => { setCodes(null); setNotice('Your recovery codes are ready to use. Keep them somewhere safe.'); }} />}
              {busy && <p className="text-secondary mt-3 mb-0" role="status">Updating your security settings...</p>}
            </div></div> : <>
              <div className="card mb-4">
                <div className="card-header"><h2 className="card-title">Two-step verification</h2></div>
                <div className="card-body">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
                    <h3 className="mb-0">Authenticator app</h3>
                    <span className={`badge ${security.totpEnabled ? 'bg-success-lt' : 'bg-secondary-lt'}`}>{security.totpEnabled ? 'Enabled' : 'Not set up'}</span>
                  </div>
                  <p className="text-secondary">{security.totpEnabled
                    ? 'Sign in with your password and a code from your authenticator app. If you lose access to the app, use a saved recovery code.'
                    : 'Your sign-ins use email verification. Set up an authenticator app to generate verification codes on your device.'}</p>
                  {!security.emailVerified && <p className="text-warning">Your email address must be verified before setting up or removing an authenticator.</p>}
                  <div className="d-flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary" onClick={() => start('totp_setup')} disabled={busy || !security.emailVerified}>
                      {security.totpEnabled ? 'Replace authenticator' : 'Set up authenticator'}
                    </button>
                    {security.totpEnabled && <button type="button" className="btn btn-outline-danger" disabled={busy || !security.emailVerified} onClick={() => start('totp_disable')}>Remove authenticator</button>}
                  </div>
                </div>
                {SHOW_RECOVERY_CODES_SECTION && security.totpEnabled && <div className="card-body border-top">
                  <h3>Recovery codes</h3>
                  <p className="text-secondary">{security.recoveryCodesRemaining ?? 0} unused recovery codes remaining. Generate a new set if you have lost your saved codes or used most of them.</p>
                  <button type="button" className="btn" onClick={() => start('recovery_codes_regenerate')} disabled={busy}>Generate new recovery codes</button>
                </div>}
              </div>
              <div className="card">
                <div className="card-header"><h2 className="card-title">Remembered browsers</h2></div>
                <div className="card-body">
                  <p className="text-secondary">{security.currentBrowserTrusted ? 'This browser is remembered and can skip the verification code at sign-in.' : 'This browser is not currently remembered.'} You still need your password when signing in.</p>
                  {forgetAll ? <div>
                    <p>Require verification at the next sign-in on every remembered browser?</p>
                    <div className="d-flex flex-wrap gap-2">
                      <button type="button" className="btn btn-outline-danger" onClick={() => forget(true)} disabled={busy}>{busy ? 'Forgetting...' : 'Confirm forget all browsers'}</button>
                      <button type="button" className="btn" onClick={() => setForgetAll(false)} disabled={busy}>Cancel</button>
                    </div>
                  </div> : <div className="d-flex flex-wrap gap-2">
                    <button type="button" className="btn" onClick={() => forget(false)} disabled={busy || !security.currentBrowserTrusted}>Forget this browser</button>
                    <button type="button" className="btn" onClick={() => setForgetAll(true)} disabled={busy}>Forget all browsers</button>
                  </div>}
                </div>
              </div>
            </>}
          </>}
        </div>
        <div className="col-lg-4 col-xl-4 d-none">
          <div className="card bg-primary-lt border-0"><div className="card-body">
            <h3>Keep access to your account</h3>
            <p>Save recovery codes somewhere you can access if you lose your phone. Your authenticator works even without a mobile signal.</p>
            <p className="mb-0">Remember browsers only on devices you control. You can forget them here whenever you need to.</p>
          </div></div>
        </div>
      </div>
    </div>
  </PageHeader>;
}
