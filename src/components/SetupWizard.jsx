import { useEffect, useState } from 'react';
import { createTenantMenuItem, saveTenantSettings } from '../api/merchantgo.js';
import { getSession, setSession, subscribeSession } from '../store/auth.js';
import { useI18n } from '../locales/index.jsx';
import { COMMON_CURRENCIES } from '../money.js';

const TYPES = [['solo', 'typeSolo', 'hintSolo'], ['staff', 'typeStaff', 'hintStaff'], ['multi', 'typeMulti', 'hintMulti']];
const EMPTY_ITEMS = [{ name: '', price: '' }, { name: '', price: '' }, { name: '', price: '' }];

// ds-allow-hardcode:start -- same inline field values as the Settings sections; no spacing tokens yet.
const fieldStyle = { backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem', minHeight: '44px' };

/**
 * First-run setup for owners and admins: business type, currency and tax, first menu items.
 * Opens by itself until setup is finished or skipped; `open` reopens it from Settings.
 */
export default function SetupWizard({ open = false, onClose }) {
  const { t, lang } = useI18n();
  const [session, setLocalSession] = useState(getSession);
  useEffect(() => subscribeSession(() => setLocalSession(getSession())), []);
  const settings = session?.settings;
  const [form, setForm] = useState(() => ({
    business_type: settings?.business_type || 'solo',
    currency: settings?.currency || 'USD',
    tax_rate: settings?.tax_rate ?? 0,
  }));
  const [items, setItems] = useState(EMPTY_ITEMS);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const firstRun = settings?.setup_completed === false && ['OWNER', 'ADMIN'].includes(session?.role?.toUpperCase());
  if (!open && !firstRun) return null;

  const names = new Intl.DisplayNames([lang], { type: 'currency' });
  const currencies = [...new Set([form.currency, ...COMMON_CURRENCIES])];
  const setItem = (index, key, value) => setItems(current => current.map((item, i) => (i === index ? { ...item, [key]: value } : item)));

  const save = async (patch, newItems) => {
    setSaving(true); setError('');
    try {
      let pending = newItems;
      for (const item of newItems) {
        await createTenantMenuItem({ name: item.name.trim(), category: t.setup.category, price: Number(item.price) });
        // Drop each saved item so a retry after an error does not add it twice.
        pending = pending.slice(1);
        setItems([...pending, ...EMPTY_ITEMS].slice(0, 3));
      }
      const result = await saveTenantSettings({ ...patch, setup_completed: true });
      setSession({ ...getSession(), settings: result.settings });
      onClose?.();
    } catch (err) {
      setError(`${t.common.error}: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const finish = (event) => {
    event.preventDefault();
    const filled = items.filter(item => item.name.trim() && item.price !== '');
    save({ business_type: form.business_type, currency: form.currency, tax_rate: Number(form.tax_rate) || 0 }, filled);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', zIndex: 9999, overflowY: 'auto' }}>
      <form role="dialog" aria-modal="true" aria-labelledby="setup-title" onSubmit={finish} className="glass-box" style={{ backgroundColor: 'var(--bg-card, var(--nav-bg))', maxWidth: '520px', width: '100%', padding: '28px', display: 'grid', gap: '18px', maxHeight: '100%', overflowY: 'auto' }}>
        <div>
          <h2 id="setup-title" style={{ margin: '0 0 6px' }}>{t.setup.title}</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t.setup.intro}</p>
        </div>

        <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
          <legend style={{ fontWeight: 700, marginBottom: '8px' }}>{t.setup.typeQuestion}</legend>
          {TYPES.map(([value, label, hint]) => (
            <label key={value} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '10px 12px', border: '1px solid', borderRadius: 'var(--radius-md)', cursor: 'pointer', borderColor: form.business_type === value ? 'var(--primary)' : 'var(--border-glass)' }}>
              <input type="radio" name="business_type" value={value} checked={form.business_type === value} onChange={() => setForm(f => ({ ...f, business_type: value }))} style={{ marginTop: '4px' }} />
              <span><strong>{t.settings[label]}</strong><br /><span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.setup[hint]}</span></span>
            </label>
          ))}
        </fieldset>

        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
          <label style={{ display: 'grid', gap: '6px' }}>{t.settings.currency}
            {/* ds-allow-native-select: the app has no custom select; Business settings uses the native one too */}
            <select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} style={fieldStyle}>
              {currencies.map(code => <option key={code} value={code}>{code} · {names.of(code)}</option>)}
            </select>
          </label>
          <label style={{ display: 'grid', gap: '6px' }}>{t.settings.taxRate}
            <input type="number" min="0" max="50" step="any" value={form.tax_rate} onChange={e => setForm(f => ({ ...f, tax_rate: e.target.value }))} style={fieldStyle} />
          </label>
        </div>
        <p style={{ margin: '-8px 0 0', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{t.setup.taxHint}</p>

        <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
          <legend style={{ fontWeight: 700, marginBottom: '8px' }}>{t.setup.items}</legend>
          {items.map((item, index) => (
            <div key={index} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '8px' }}>
              <input aria-label={`${t.menu.name} ${index + 1}`} placeholder={t.menu.name} value={item.name} maxLength={120} onChange={e => setItem(index, 'name', e.target.value)} style={fieldStyle} />
              <input aria-label={`${t.menu.price} ${index + 1}`} placeholder={t.menu.price} type="number" min="0" step="any" value={item.price} onChange={e => setItem(index, 'price', e.target.value)} style={fieldStyle} />
            </div>
          ))}
        </fieldset>

        {error && <p role="alert" style={{ margin: 0, color: 'var(--accent-error)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" disabled={saving} onClick={() => (open ? onClose?.() : save({}, []))}>
            {open ? t.common.cancel : t.setup.skip}
          </button>
          <button type="submit" className="btn-pos" disabled={saving}>{saving ? t.common.loading : t.setup.finish}</button>
        </div>
      </form>
    </div>
  );
}
// ds-allow-hardcode:end
