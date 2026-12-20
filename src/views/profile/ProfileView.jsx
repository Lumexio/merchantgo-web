import { useEffect, useState } from 'react';
import { getSession } from '../../store/auth.js';
import { listTenantMenuItems, listTenantStaff, listTenantBranches, createCheckoutSession, createPortalSession, refreshPlan } from '../../api/merchantgo.js';
import { useI18n } from '../../locales/index.jsx';
import PlanBadge from '../../components/ui/PlanBadge.jsx';
import AccountSecurity from '../../components/AccountSecurity.jsx';
import { planName } from '../../screens.js';

// Brand names stay in English; prices are the live Stripe prices.
const PLANS = [
  { code: 'FREE', prices: { solo: '$0', team: '$0' }, limits: [25, 1, 1] },
  { code: 'PRO', prices: { solo: '$12.99', team: '$59.99' }, limits: [100, 3, 1] },
  { code: 'ENTERPRISE', prices: { solo: '$39.99', team: '$119.99' }, limits: [250, 100, 25] },
];

export default function ProfileView() {
  const { t } = useI18n();
  const [session, setSessionState] = useState(getSession);
  const limits = session?.entitlements?.limits || {};
  const isOwner = session?.role === 'OWNER';
  const isPaid = Boolean(session?.plan) && session.plan !== 'FREE';
  const [billingError, setBillingError] = useState('');

  useEffect(() => {
    // Picks up a plan change from Stripe, e.g. on return from checkout.
    refreshPlan().then(next => next && setSessionState(next)).catch(() => null);
  }, []);

  const [counts, setCounts] = useState({ menuItems: '…', staff: '…', branches: '…' });
  const [countError, setCountError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const [menuData, staffData, branchData] = await Promise.allSettled([
          listTenantMenuItems(),
          listTenantStaff(),
          listTenantBranches(),
        ]);
        setCounts({
          menuItems: menuData.status === 'fulfilled'
            ? (Array.isArray(menuData.value) ? menuData.value : (menuData.value?.items || [])).length
            : '—',
          staff: staffData.status === 'fulfilled'
            ? (Array.isArray(staffData.value) ? staffData.value : (staffData.value?.staff || [])).length
            : '—',
          branches: branchData.status === 'fulfilled'
            ? (Array.isArray(branchData.value) ? branchData.value : (branchData.value?.branches || [])).length
            : '—',
        });
        const errors = [menuData, staffData, branchData]
          .filter(result => result.status === 'rejected')
          .map(result => result.reason?.message)
          .filter(Boolean);
        if (errors.length) setCountError(errors[0]);
      } catch (err) {
        setCountError(err.message);
      }
    };
    load();
  }, []);

  const handleUpgrade = async (planCode, accountType) => {
    setBillingError('');
    try {
      const res = await createCheckoutSession(planCode, accountType);
      if (res && res.checkout_url) {
        window.location.href = res.checkout_url;
      }
    } catch (err) {
      setBillingError(err.message === 'EMAIL_NOT_VERIFIED' ? t.account.confirmFirst : err.message);
    }
  };

  const handleManage = async () => {
    setBillingError('');
    try {
      const res = await createPortalSession();
      if (res?.url) window.location.href = res.url;
    } catch (err) {
      setBillingError(err.message);
    }
  };

  return (
    <div style={{ maxWidth: '640px' }}>
      <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', marginBottom: '32px' }}>{t.profile.title}</h1>

      <div className="glass-panel" style={{ marginBottom: '24px' }}>
        <h2 style={{ fontFamily: 'var(--font-mono)', marginBottom: '16px', fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t.profile.accountInfo}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t.common.name}</span>
            <span style={{ fontWeight: 600 }}>{session?.name || '—'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t.auth.email}</span>
            <span style={{ fontWeight: 600 }}>{session?.email || '—'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-muted)' }}>{t.common.role}</span>
            <span style={{ color: 'var(--primary)', fontWeight: 700 }}>{t.roles[session?.role] || session?.role || '—'}</span>
          </div>
        </div>
      </div>

      {isOwner && !session?.session_temporary && <AccountSecurity session={session} onChange={setSessionState} />}

      <div className="glass-panel" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t.profile.planLimits}</h2>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isPaid && <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{session?.entitlements?.accountType === 'solo' ? t.profile.solo : t.profile.team}</span>}
            <PlanBadge plan={session?.plan || 'FREE'} />
          </span>
        </div>
        {countError && <p style={{ color: 'var(--accent-error)', fontSize: '0.8rem', marginBottom: '12px' }}>{countError}</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.9rem' }}>
          {[
            { label: t.profile.menuItems, current: counts.menuItems, max: limits.menuItems || '—' },
            { label: t.profile.staff, current: counts.staff, max: limits.staff || '—' },
            { label: t.profile.branches, current: counts.branches, max: limits.branches || '—' },
          ].map(({ label, current, max }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--text-muted)' }}>{label}</span>
              <span style={{ fontWeight: 600 }}>{current} / {max}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-panel" style={{ marginBottom: '24px' }}>
        <h2 style={{ fontFamily: 'var(--font-mono)', marginBottom: '16px', fontSize: '1rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{t.profile.plan}</h2>
        {billingError && <p role="alert" style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{billingError}</p>}
        {!isOwner && <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '12px' }}>{t.profile.ownerOnly}</p>}
        {isOwner && isPaid && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '16px' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.profile.manageHint}</p>
            <button onClick={handleManage} className="btn-pos">{t.profile.manageSubscription}</button>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {PLANS.map(plan => {
            const isCurrent = session?.plan === plan.code;
            return (
              <div key={plan.code} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '16px', borderRadius: 'var(--radius-md)',
                border: `1px solid ${isCurrent ? 'var(--primary)' : 'var(--border-glass)'}`,
                backgroundColor: isCurrent ? 'rgba(255,107,0,0.08)' : 'transparent',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <strong style={{ fontSize: '0.95rem' }}>{planName(plan.code)}</strong>
                    {isCurrent && <span style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 700 }}>{t.profile.current}</span>}
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{t.profile.menuItems}: {plan.limits[0]} · {t.profile.staff}: {plan.limits[1]} · {t.profile.branches}: {plan.limits[2]}</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {plan.code !== 'FREE' ? (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t.profile.solo} <strong style={{ color: 'var(--text-main)' }}>{plan.prices.solo}{t.profile.perMonth}</strong></span>
                          {isOwner && !isPaid && (
                            <button onClick={() => handleUpgrade(plan.code, 'solo')} style={{ fontSize: '0.75rem', color: 'var(--primary)', background: 'transparent', cursor: 'pointer', border: '1px solid rgba(var(--primary-rgb, 255, 107, 0), 0.4)', borderRadius: 0, padding: '4px 10px' }}>{t.profile.upgradeSolo}</button>
                          )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{t.profile.team} <strong style={{ color: 'var(--text-main)' }}>{plan.prices.team}{t.profile.perMonth}</strong></span>
                          {isOwner && !isPaid && (
                            <button onClick={() => handleUpgrade(plan.code, 'team')} style={{ fontSize: '0.75rem', color: 'var(--primary)', background: 'transparent', cursor: 'pointer', border: '1px solid rgba(var(--primary-rgb, 255, 107, 0), 0.4)', borderRadius: 0, padding: '4px 10px' }}>{t.profile.upgradeTeam}</button>
                          )}
                        </div>
                      </>
                    ) : (
                      <p style={{ fontWeight: 700, color: isCurrent ? 'var(--primary)' : 'var(--text-main)', marginBottom: '6px' }}>{plan.prices.solo}{t.profile.perMonth}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
