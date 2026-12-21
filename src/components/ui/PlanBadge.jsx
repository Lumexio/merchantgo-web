import { planName } from '../../screens.js';

export default function PlanBadge({ plan }) {
  const colors = { FREE: 'var(--text-muted)', STARTER: 'var(--accent-card)', PRO: 'var(--primary)', ENTERPRISE: 'var(--text-main)' };
  return (
    // An outline, not a fill: the plan colours under text failed contrast in some themes; the text stays the page's own.
    <span style={{ border: `2px solid ${colors[plan] || 'var(--text-muted)'}`, color: 'var(--text-main)', borderRadius: 0, padding: '2px 10px', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.03em' }}>
      {planName(plan)}
    </span>
  );
}
