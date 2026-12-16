import { useState } from 'react';
import { discountOrder } from '../api/merchantgo.js';
import { useI18n } from '../locales/index.jsx';

// ds-allow-hardcode:start -- same inline field values as the setup and settings dialogs.
const field = { padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glass)', background: 'var(--glass-overlay)', color: 'var(--text-main)' };

/** A manager discount on an open order: an amount or a percent, with a required reason. The server checks the role. */
export default function DiscountDialog({ order, onDone, onClose }) {
  const { t } = useI18n();
  const [type, setType] = useState(order.discount?.type || 'PERCENT');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true); setError('');
    try {
      await discountOrder(order.id, { type, value: Number(value), reason: reason.trim() });
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', zIndex: 9999 }}>
      <form role="dialog" aria-modal="true" aria-labelledby="discount-title" onSubmit={submit} className="glass-box" style={{ backgroundColor: 'var(--bg-card, var(--nav-bg))', maxWidth: '420px', width: '100%', padding: '28px', display: 'grid', gap: '16px' }}>
        <h2 id="discount-title" style={{ margin: 0, fontFamily: 'Outfit', fontSize: '1.3rem' }}>{t.discount.title} #{String(order.id).slice(-6)}</h2>
        <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'flex', gap: '20px' }}>
          <legend style={{ marginBottom: '8px', color: 'var(--text-muted)' }}>{t.common.type}</legend>
          {[['PERCENT', t.discount.percent], ['AMOUNT', t.discount.amount]].map(([key, label]) => (
            <label key={key} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input type="radio" name="discount_type" value={key} checked={type === key} onChange={() => setType(key)} />{label}
            </label>
          ))}
        </fieldset>
        <label style={{ display: 'grid', gap: '6px' }}>{t.discount.value}{type === 'PERCENT' ? ' (%)' : ''}
          <input type="number" required min="0.01" max={type === 'PERCENT' ? 100 : undefined} step="any" value={value} onChange={e => setValue(e.target.value)} style={field} />
        </label>
        <label style={{ display: 'grid', gap: '6px' }}>{t.discount.reason}
          <input required maxLength={200} value={reason} onChange={e => setReason(e.target.value)} style={field} />
        </label>
        {error && <p role="alert" style={{ margin: 0, color: 'var(--accent-error)' }}>{error}</p>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button type="button" className="btn-secondary" onClick={onClose}>{t.common.cancel}</button>
          <button type="submit" className="btn-pos" disabled={saving || !reason.trim()}>{saving ? t.common.loading : t.discount.apply}</button>
        </div>
      </form>
    </div>
  );
}
// ds-allow-hardcode:end
