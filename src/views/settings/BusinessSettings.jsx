import { useState } from 'react';
import { saveTenantSettings } from '../../api/merchantgo.js';
import { getSession, setSession } from '../../store/auth.js';
import { useI18n } from '../../locales/index.jsx';
import { COMMON_CURRENCIES } from '../../money.js';
import SetupWizard from '../../components/SetupWizard.jsx';


// ds-allow-hardcode:start -- same inline field values as the other Settings sections; no spacing tokens yet.
const fieldStyle = { backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem' };

/** Business name, address, currency, tax and business type; owners and admins only (the server enforces it too). */
export default function BusinessSettings() {
  const { t, lang } = useI18n();
  const [form, setForm] = useState(() => getSession()?.settings || {});
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [wizard, setWizard] = useState(false);
  const names = new Intl.DisplayNames([lang], { type: 'currency' });
  const currencies = [...new Set([form.currency || 'USD', ...COMMON_CURRENCIES])];
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true); setStatus('');
    try {
      const { settings } = await saveTenantSettings({
        business_name: form.business_name || '',
        address: form.address || '',
        currency: form.currency || 'USD',
        tax_rate: Number(form.tax_rate) || 0,
        prices_include_tax: form.prices_include_tax !== false,
        business_type: form.business_type || 'solo',
      });
      setSession({ ...getSession(), settings });
      setForm(settings);
      setStatus(t.settings.businessSaved);
    } catch (err) {
      setStatus(`${t.common.error}: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <form onSubmit={save} style={{ display: 'grid', gap: '12px', maxWidth: '520px' }}>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.businessName}
        <input value={form.business_name || ''} onChange={e => set('business_name', e.target.value)} maxLength={120} style={fieldStyle} />
      </label>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.address}
        <input value={form.address || ''} onChange={e => set('address', e.target.value)} maxLength={240} style={fieldStyle} />
      </label>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.currency}
        <select value={form.currency || 'USD'} onChange={e => set('currency', e.target.value)} style={fieldStyle}>
          {currencies.map(code => <option key={code} value={code}>{code} · {names.of(code)}</option>)}
        </select>
      </label>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.taxRate}
        <input type="number" min="0" max="50" step="0.01" value={form.tax_rate ?? 0} onChange={e => set('tax_rate', e.target.value)} style={fieldStyle} />
      </label>
      <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <input type="checkbox" checked={form.prices_include_tax !== false} onChange={e => set('prices_include_tax', e.target.checked)} />
        {t.settings.pricesIncludeTax}
      </label>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.businessType}
        <select value={form.business_type || 'solo'} onChange={e => set('business_type', e.target.value)} style={fieldStyle}>
          <option value="solo">{t.settings.typeSolo}</option>
          <option value="staff">{t.settings.typeStaff}</option>
          <option value="multi">{t.settings.typeMulti}</option>
        </select>
      </label>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button type="submit" className="btn-pos" disabled={saving}>{saving ? t.common.loading : t.common.save}</button>
        <button type="button" className="btn-secondary" onClick={() => setWizard(true)}>{t.setup.rerun}</button>
        {status && <span role="status" style={{ fontSize: '0.85rem', color: status.startsWith(t.common.error) ? 'var(--accent-error)' : 'var(--accent-success)' }}>{status}</span>}
      </div>
    </form>
    {wizard && <SetupWizard open onClose={() => { setWizard(false); setForm(getSession()?.settings || {}); }} />}
    </>
  );
}
// ds-allow-hardcode:end
