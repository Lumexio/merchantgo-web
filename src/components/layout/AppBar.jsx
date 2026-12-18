import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import {
  clearSession,
  getSelectedTenant,
  getSession,
  setSession,
  setSelectedTenant,
  subscribeSession,
} from '../../store/auth.js';
import { listTenantBranches, logoutAppwriteSession } from '../../api/merchantgo.js';
import { branchKey, managesLocations, planName, shownName } from '../../screens.js';
import { useI18n } from '../../locales/index.jsx';
import { Menu } from 'lucide-react';

export default function AppBar({ onMenuToggle }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [session, setSessionState] = useState(() => getSession());

  useEffect(() => subscribeSession(() => setSessionState(getSession())), []);

  const handleLogout = async () => {
    if (session?.isCloud) await Promise.resolve(logoutAppwriteSession()).catch(() => {});
    clearSession();
    navigate('/login');
  };

  const [branches, setBranches] = useState([]);
  const multi = managesLocations(session);
  useEffect(() => {
    if (!multi) return;
    listTenantBranches().then(data => setBranches((data?.branches || []).filter(branch => branch.active !== false))).catch(() => setBranches([]));
  }, [multi]);
  // Every request then carries the chosen location; reloading makes each screen fetch that location's data.
  const switchBranch = (id) => {
    setSession({ ...getSession(), selected_branch: id === session?.branch_id ? undefined : id });
    window.location.reload();
  };

  const selectedTenant = getSelectedTenant(session);
  const tenantOptions = Array.isArray(session?.tenants) ? session.tenants : [];
  const showTenantSelect = !session?.session_temporary && tenantOptions.length > 1;
  // The business, by its name; the tenant id is internal.
  const tenantLabel = selectedTenant?.name || session?.tenant_name || session?.settings?.business_name;
  const tenantChipStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 10px',
    borderRadius: '999px',
    border: '1px solid rgba(var(--primary-rgb), 0.28)',
    backgroundColor: 'rgba(var(--primary-rgb, 255, 107, 0), 0.15)',
    color: 'var(--text-main)',
    fontSize: '0.78rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  };

  return (
    <header style={{ borderBottom: '1px solid var(--border-glass)', padding: '12px 24px', backgroundColor: 'var(--header-bg)', backdropFilter: 'blur(16px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button onClick={onMenuToggle} className="menu-toggle-btn" aria-label={t.common.navigation}>
          <Menu size={20} />
        </button>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          {session?.name} <span style={{ color: 'var(--primary)', fontWeight: 700 }}>({t.roles[session?.role] || session?.role})</span>
          {' · '}
          <span style={{ color: 'var(--text-muted)' }}>{t.common.plan}: <strong style={{ color: 'var(--text-main)' }}>{planName(session?.plan)}</strong></span>
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {multi && branches.length > 1 && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {t.branches.location}
            {/* ds-allow-native-select: matches the business switcher beside it */}
            <select value={session?.selected_branch || session?.branch_id || ''} onChange={event => switchBranch(event.target.value)} style={{ minWidth: '140px', padding: '7px 10px', borderRadius: '10px', border: '1px solid var(--border-glass)', backgroundColor: 'var(--glass-overlay)', color: 'var(--text-main)', fontSize: '0.82rem' }}>
              {branches.map(branch => <option key={branchKey(branch)} value={branchKey(branch)}>{shownName(branch.name, t)}</option>)}
            </select>
          </label>
        )}
        {!session?.session_temporary && tenantLabel && !showTenantSelect && (
          <span style={tenantChipStyle}>
            {tenantLabel}
          </span>
        )}
        {showTenantSelect && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', color: session?.consolidated ? 'var(--primary)' : 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
              <input 
                type="checkbox" 
                checked={session?.consolidated === true} 
                onChange={(e) => setSession({ ...session, consolidated: e.target.checked })}
                style={{ accentColor: 'var(--primary)' }}
              />
              {t.dashboard.consolidated}
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', opacity: session?.consolidated ? 0.5 : 1 }}>
              {t.dashboard.tenant}
              <select
                disabled={session?.consolidated === true}
                value={selectedTenant?.tenant_id || session?.tenant_id || ''}
                onChange={(event) => setSelectedTenant(event.target.value)}
                style={{
                  minWidth: '160px',
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-glass)',
                  backgroundColor: 'var(--glass-overlay)',
                  color: 'var(--text-main)',
                  fontSize: '0.82rem',
                }}
              >
                {tenantOptions.map((tenant) => (
                  <option key={tenant.tenant_id} value={tenant.tenant_id}>
                    {tenant.name || tenant.tenant_id}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <button onClick={handleLogout} className="btn-secondary" style={{ padding: '7px 14px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px', borderColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', color: 'var(--accent-error)' }}>
          <LogOut size={15} /> {t.common.logout}
        </button>
      </div>
    </header>
  );
}
