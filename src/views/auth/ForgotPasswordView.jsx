import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { requestPasswordReset, resetPassword } from '../../api/merchantgo.js';
import { useI18n } from '../../locales/index.jsx';

// ds-allow-hardcode:start -- same inline layout values as LoginView and RegisterView; this app has no spacing or size tokens yet.

const inputStyle = { backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '12px 16px', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' };

export default function ForgotPasswordView() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true); setError('');
    try {
      if (!codeSent) {
        await requestPasswordReset(email);
        setCodeSent(true);
      } else {
        await resetPassword(email, code, password);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-dark)' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '420px', padding: '40px' }}>
        <h1 style={{ fontFamily: 'Outfit', fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>{t.reset.title}</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>{codeSent ? t.reset.codeSent : t.reset.intro}</p>

        {error && (
          <div role="alert" style={{ backgroundColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.15)', border: '1px solid rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', borderRadius: 'var(--radius-md)', padding: '12px', color: 'var(--accent-error)', marginBottom: '16px', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder={t.auth.email} aria-label={t.auth.email} required disabled={codeSent} style={inputStyle} />
          {codeSent && (
            <>
              <input type="text" value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder={t.reset.code} aria-label={t.reset.code} required autoComplete="one-time-code" maxLength={8} style={{ ...inputStyle, letterSpacing: '0.2em' }} />
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t.reset.newPassword} aria-label={t.reset.newPassword} required minLength={8} autoComplete="new-password" style={inputStyle} />
            </>
          )}
          <button type="submit" className="btn-pos" disabled={loading} style={{ width: '100%', justifyContent: 'center' }}>
            {loading ? t.common.loading : codeSent ? t.reset.save : t.reset.sendCode}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '24px', fontSize: '0.85rem' }}>
          <Link to="/login" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>{t.reset.back}</Link>
        </p>
      </div>
    </div>
  );
}
// ds-allow-hardcode:end
