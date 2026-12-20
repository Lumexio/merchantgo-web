import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { requestPasswordReset, resetPassword } from '../../api/merchantgo.js';
import { Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';

// ds-allow-hardcode:start -- same inline layout values as LoginView and RegisterView; this app has no spacing or size tokens yet.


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
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', fontWeight: 800, marginBottom: '8px' }}>{t.reset.title}</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '24px' }}>{codeSent ? t.reset.codeSent : t.reset.intro}</p>

        {error && (
          <div role="alert" style={{ backgroundColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.15)', border: '1px solid rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', borderRadius: 'var(--radius-md)', padding: '12px', color: 'var(--accent-error)', marginBottom: '16px', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Field label={t.auth.email} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required disabled={codeSent} />
          {codeSent && (
            <>
              <Field label={t.reset.code} value={code} onChange={e => setCode(e.target.value.toUpperCase())} required autoComplete="one-time-code" maxLength={8} style={{ textTransform: 'uppercase', letterSpacing: '0.2em' }} />
              <Field label={t.reset.newPassword} type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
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
