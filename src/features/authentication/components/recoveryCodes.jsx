import React, { useState } from 'react';
import PropTypes from 'prop-types';

export default function RecoveryCodes({ codes, onDone }) {
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState('');
  const contents = `Pillars recovery codes\n\n${codes.join('\n')}\n\nEach code can be used once. Store these codes somewhere safe.\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pillars-recovery-codes.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contents);
      setMessage('Recovery codes copied. Store them somewhere safe.');
    } catch {
      setMessage('Copy is unavailable. Download the codes or select and copy them manually.');
    }
  };
  return <div>
    <h2 className="card-title">Save your recovery codes</h2>
    <p className="text-secondary">Use these codes if you lose access to your authenticator app. Each code works once.</p>
    <div className="alert alert-warning" role="alert">These codes are shown only once. Save them in a safe place before leaving this page. Any previous recovery codes have been replaced.</div>
    <div className="row g-2 mb-3">
      {codes.map((code, index) => <div className="col-12 col-sm-6" key={index}><code className="d-block p-2 border rounded text-center user-select-all text-break">{code}</code></div>)}
    </div>
    <div className="d-flex flex-wrap gap-2 mb-3">
      <button type="button" className="btn" onClick={download}>Download codes</button>
      <button type="button" className="btn" onClick={copy}>Copy codes</button>
    </div>
    {message && <p className="text-secondary" role="status">{message}</p>}
    <label className="form-check mb-3">
      <input type="checkbox" className="form-check-input" checked={saved} onChange={event => setSaved(event.target.checked)} />
      <span className="form-check-label">I have saved my recovery codes</span>
    </label>
    <button type="button" className="btn btn-primary" disabled={!saved} onClick={onDone}>Done</button>
  </div>;
}

RecoveryCodes.propTypes = {
  codes: PropTypes.arrayOf(PropTypes.string).isRequired,
  onDone: PropTypes.func.isRequired,
};
