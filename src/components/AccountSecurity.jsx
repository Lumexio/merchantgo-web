import { useState } from 'react';
import { changePassword, resendVerification, verifyEmail } from '../api/merchantgo.js';
import { getSession, setSession } from '../store/auth.js';
import { useI18n } from '../locales/index.jsx';
import { Button, Field, notify } from './ui/index.jsx';

/** The owner confirms the account email with the emailed code and changes the password. */
export default function AccountSecurity({ session, onChange }) {
  const { t } = useI18n();
  const a = t.account;
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [passwords, setPasswords] = useState({ current: '', next: '', repeat: '' });
  const [passwordError, setPasswordError] = useState('');
  const [busy, setBusy] = useState('');

  const confirm = async (event) => {
    event.preventDefault();
    setBusy('verify'); setCodeError('');
    try {
      await verifyEmail(code.trim());
      markConfirmed();
    } catch (err) {
      setCodeError(err.message);
    } finally {
      setBusy('');
    }
  };

  const markConfirmed = () => {
    const next = { ...getSession(), email_verified: true };
    setSession(next);
    onChange?.(next);
    notify(a.confirmed, 'success');
  };

  const resend = async () => {
    setBusy('resend'); setCodeError('');
    try {
      // Confirmed meanwhile (another browser): the server says so instead of sending a code.
      if ((await resendVerification())?.email_verified) markConfirmed();
      else notify(a.resent, 'success');
    } catch (err) {
      setCodeError(err.message);
    } finally {
      setBusy('');
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setPasswordError('');
    if (passwords.next !== passwords.repeat) return setPasswordError(a.mismatch);
    setBusy('password');
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords({ current: '', next: '', repeat: '' });
      notify(a.saved, 'success');
    } catch (err) {
      setPasswordError(err.message);
    } finally {
      setBusy('');
    }
  };
  const setPassword = key => e => setPasswords(current => ({ ...current, [key]: e.target.value }));

  // ds-allow-hardcode:start -- same panel values as the other Profile sections.
  return (
    <section id="security" className="glass-panel" style={{ marginBottom: '24px', display: 'grid', gap: '24px' }} aria-labelledby="security-title">
      <h2 id="security-title" style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{a.security}</h2>

      {session?.email_verified === false && (
        <form onSubmit={confirm} style={{ display: 'grid', gap: '12px' }}>
          <h3 style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem' }}>{a.unconfirmed}</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>{a.unconfirmedBody.replace('{email}', session.email || '')}</p>
          <Field label={a.code} value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoComplete="one-time-code" maxLength={8} required error={codeError || undefined} />
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Button type="submit" disabled={busy !== '' || code.trim().length < 8}>{a.confirm}</Button>
            <Button variant="secondary" onClick={resend} disabled={busy !== ''}>{a.resend}</Button>
          </div>
        </form>
      )}

      <form onSubmit={save} style={{ display: 'grid', gap: '12px' }}>
        <h3 style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem' }}>{a.changePassword}</h3>
        <input type="email" autoComplete="username" value={session?.email || ''} readOnly hidden />
        <Field label={a.current} type="password" autoComplete="current-password" value={passwords.current} onChange={setPassword('current')} required />
        <Field label={a.new} type="password" autoComplete="new-password" minLength={8} value={passwords.next} onChange={setPassword('next')} required />
        <Field label={a.repeat} type="password" autoComplete="new-password" minLength={8} value={passwords.repeat} onChange={setPassword('repeat')} required error={passwordError || undefined} />
        <div>
          <Button type="submit" disabled={busy !== ''}>{a.save}</Button>
        </div>
      </form>
    </section>
  );
  // ds-allow-hardcode:end
}
