import React, { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { authenticationRequest, isAuthenticatedResponse, verificationChallenge } from '../../features/authentication/api';
import VerificationForm from '../../features/authentication/components/verificationForm';
import useDeadline from '../../features/authentication/hooks/useDeadline';
import { forgetTrustedBrowser, getTrustedBrowserToken, saveTrustedBrowserToken } from '../../features/authentication/trustedBrowser';
import { useTheme } from '../../hooks/useTheme';
import DataLoading from '../../components/dataLoading';

export default function Login({ setToken }) {
  const [username, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [loginError, setLoginError] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const retryWait = useDeadline(retryAt);
  const pending = useRef(false);
  const controller = useRef(null);
  const { theme, loading, error } = useTheme();
  const usernameRef = useRef(null);

  const validate = () => {
    const errors = {};
    if (!username.trim()) errors.username = 'Email address is required';
    if (!password) errors.password = 'Password is required';
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pending.current || retryWait) return;
    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setLoginError('');

    pending.current = true;
    setSubmitting(true);
    controller.current = new AbortController();
    try {
      const result = await authenticationRequest('login', {
        body: { username: username.trim(), password, environmentId: theme?.environmentId ?? null,
          trustedBrowserToken: getTrustedBrowserToken(username) },
        signal: controller.current.signal,
      });
      if (controller.current.signal.aborted) return;
      if (result.status === 202 || result.data?.status === 'verification_required') {
        // Password was accepted, but any existing browser trust was not sufficient.
        forgetTrustedBrowser(username);
        setChallenge(verificationChallenge(result.data));
        setPassword('');
      } else {
        completeLogin(result);
      }
    } catch (failure) {
      if (controller.current.signal.aborted) return;
      if (failure.status === 429) setRetryAt(Date.now() + (failure.retryAfterSeconds || 60) * 1000);
      setLoginError(failure.status === 401 ? 'Incorrect username or password' : failure.message);
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };

  const completeLogin = ({ data, status }, verification) => {
    if (!isAuthenticatedResponse(data, status)) throw new Error('Sign-in was not completed. Please try again.');
    const canRemember = verification?.rememberBrowser || (!verification && Boolean(getTrustedBrowserToken(username)));
    if (canRemember && data.trustedBrowserToken) {
      saveTrustedBrowserToken(username, data.trustedBrowserToken, data.trustedBrowserExpiresAt);
    }
    setPassword('');
    const session = { ...data };
    delete session.trustedBrowserToken;
    delete session.trustedBrowserExpiresAt;
    // Account sign-in requires a choice even when the API selects the only environment.
    setToken({ ...session, requiresEnvironmentSelection: !theme?.environmentId && !data.scope });
  };

  const cancelVerification = () => {
    setChallenge(null);
    setPassword('');
    setLoginError('');
  };

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => { if (!challenge) usernameRef.current?.focus(); }, [challenge]);

  useEffect(() => {
    if (!theme || theme.init) return;

    var loginRedirectUrl = getDomainLoginRedirectUrl(theme);
    if (loginRedirectUrl) {
      window.location.replace(loginRedirectUrl);
    } else {
      usernameRef.current?.focus();
    }

    document.title = theme?.title ? `${theme.title}` : 'Pillars';
    if (theme?.favicon?.url) {
      const favicon = document.querySelector('link[rel="icon"]');

      if (favicon) {
        favicon.href = theme.favicon.url;
      } else {
        const newFavicon = document.createElement('link');
        newFavicon.rel = 'icon';
        newFavicon.href = theme.favicon.url;
        document.head.appendChild(newFavicon);
      }
    }
  }, [theme]);

  if (loading) return <DataLoading title="Loading Theme" />;
  if (error) return <div>Error! {error}</div>;

  return (
    <div className="page-wrapper page-center" style={{ background: theme?.loginColor ?? '#f1f5f9', position: 'relative' }}>
      <div className="container container-tight py-4">
        <div className="card card-md box-shadow">
          <div className="card-body">
            <div className="text-center mb-4 d-print-none text-white">
              <img src={theme?.loginLogo?.url ?? `/images/logo-dark.png`} alt="Pillars" style={{ maxWidth: '300px', maxHeight: '165px' }} />
            </div>
            {challenge ? <VerificationForm key={challenge.challengeId} challenge={challenge} onComplete={completeLogin} onCancel={cancelVerification} allowRemember /> : <>
              <h2 className="h2 text-center mb-4">Log into your account</h2>
              <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
                <fieldset className="border-0 p-0 m-0" disabled={submitting}>
                  <div className="mb-3">
                    <label className="form-label" htmlFor="login-username">Email address</label>
                    <input
                      id="login-username"
                      type="email"
                      ref={usernameRef}
                      className={`form-control ${errors.username ? 'is-invalid' : ''}`}
                      placeholder="Email"
                      autoComplete="username"
                      value={username}
                      aria-invalid={Boolean(errors.username)}
                      aria-describedby={errors.username ? 'login-username-error' : undefined}
                      onChange={(e) => setUserName(e.target.value)}
                    />
                    {errors.username && <div className="invalid-feedback" id="login-username-error">{errors.username}</div>}
                  </div>
                  <div className="mb-2">
                    <label className="form-label" htmlFor="login-password">Password</label>
                    <input
                      id="login-password"
                      type="password"
                      className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                      placeholder="Password"
                      autoComplete="current-password"
                      value={password}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'login-password-error' : undefined}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    {errors.password && <div className="invalid-feedback" id="login-password-error">{errors.password}</div>}
                  </div>
                  <div className="mb-2 text-end">
                    <a href="/account/forgotPassword" className="small">Forgot password</a>
                  </div>
                  {loginError && <div className="text-danger mb-2" role="alert">{loginError}</div>}
                  <div className="form-footer">
                    <button type="submit" className="btn btn-primary w-100" disabled={submitting || retryWait > 0}>{submitting ? 'Signing in...' : retryWait ? `Try again in ${retryWait}s` : 'Sign in'}</button>
                  </div>
                </fieldset>
              </form>
              {theme && !theme.init && !theme.environmentId && (
                <div className="text-center text-muted mt-3">
                  Don&apos;t have an account? <a href="/account/createAccount">Create account</a>
                </div>
              )}
            </>}
          </div>
        </div>
      </div>
    </div>
  );
}

Login.propTypes = {
  setToken: PropTypes.func.isRequired,
};

function getDomainLoginRedirectUrl(theme) {
  if (!Array.isArray(theme?.domains)) return null;

  const currentHost = window.location.hostname.toLowerCase();
  const match = theme.domains.find((domain) => {
    return domain?.domain?.toLowerCase() === currentHost && domain?.loginUrl;
  });

  if (!match) return null;

  let redirectUrl;
  try {
    redirectUrl = new URL(match.loginUrl, window.location.origin);
  } catch {
    return null;
  }

  if (redirectUrl.origin === window.location.origin) return null;
  return redirectUrl.href;
}
