import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { loginAppwriteUser } from '../../api/merchantgo.js';
import { Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';

export default function LoginView() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await loginAppwriteUser(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-dark)' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '420px', padding: '40px' }}>
        <div style={{ textAlign: 'center', marginBottom: '32px' }}>
          <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '2rem', fontWeight: 900 }}>
            Merchant<span style={{ color: 'var(--primary)' }}>Go</span>
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '8px', fontSize: '0.9rem' }}>{t.auth.adminPortal}</p>
        </div>

        {error && (
          <div style={{ backgroundColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.15)', border: '1px solid rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', borderRadius: 'var(--radius-md)', padding: '12px', color: 'var(--accent-error)', marginBottom: '16px', fontSize: '0.85rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <Field label={t.auth.email} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          <Field label={t.auth.password} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
          <button type="submit" className="btn-pos" disabled={loading} style={{ width: '100%', justifyContent: 'center' }}>
            {loading ? t.auth.loggingIn : t.auth.signIn}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: '16px', fontSize: '0.85rem' }}>
          <Link to="/forgot-password" style={{ color: 'var(--text-muted)' }}>{t.reset.forgot}</Link>
        </p>

        <p style={{ textAlign: 'center', marginTop: '24px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          {t.auth.noAccount}{' '}
          <Link to="/register" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
            {t.auth.register}
          </Link>
        </p>
      </div>
    </div>
  );
}
