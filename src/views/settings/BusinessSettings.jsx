import { useState } from 'react';
import { saveTenantSettings } from '../../api/merchantgo.js';
import { getSession, setSession } from '../../store/auth.js';
import { useI18n } from '../../locales/index.jsx';
import { COMMON_CURRENCIES } from '../../money.js';
import SetupWizard from '../../components/SetupWizard.jsx';
import { Button, Field } from '../../components/ui/index.jsx';


// ds-allow-hardcode:start -- same inline field values as the other Settings sections; no spacing tokens yet.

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
  const tables = form.tables || [];
  const setTable = (index, key, value) => set('tables', tables.map((table, i) => (i === index ? { ...table, [key]: value } : table)));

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
        tables: tables.filter(table => table.name?.trim()),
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
      <Field label={t.settings.businessName} value={form.business_name || ''} onChange={e => set('business_name', e.target.value)} maxLength={120} />
      <Field label={t.settings.address} value={form.address || ''} onChange={e => set('address', e.target.value)} maxLength={240} />
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.currency}
        <select value={form.currency || 'USD'} onChange={e => set('currency', e.target.value)} className="ui-input">
          {currencies.map(code => <option key={code} value={code}>{code} · {names.of(code)}</option>)}
        </select>
      </label>
      <Field label={t.settings.taxRate} type="number" min="0" max="50" step="0.01" value={form.tax_rate ?? 0} onChange={e => set('tax_rate', e.target.value)} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <input type="checkbox" checked={form.prices_include_tax !== false} onChange={e => set('prices_include_tax', e.target.checked)} />
        {t.settings.pricesIncludeTax}
      </label>
      <label style={{ display: 'grid', gap: '6px' }}>{t.settings.businessType}
        <select value={form.business_type || 'solo'} onChange={e => set('business_type', e.target.value)} className="ui-input">
          <option value="solo">{t.settings.typeSolo}</option>
          <option value="staff">{t.settings.typeStaff}</option>
          <option value="multi">{t.settings.typeMulti}</option>
        </select>
      </label>
      {/* A solo counter has no tables; restaurants with staff set the ones waiters pick on the Android app. */}
      {(form.business_type || 'solo') !== 'solo' && (
        <fieldset style={{ border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '16px', display: 'grid', gap: '8px' }}>
          <legend style={{ padding: '0 6px' }}>{t.settings.tables}</legend>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.settings.tablesHint}</p>
          {tables.map((table, index) => (
            <div key={index} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '8px' }}>
              <input aria-label={`${t.settings.tableName} ${index + 1}`} placeholder={t.settings.tableName} value={table.name || ''} maxLength={40} onChange={e => setTable(index, 'name', e.target.value)} className="ui-input" />
              <input aria-label={`${t.settings.tableArea} ${index + 1}`} placeholder={t.settings.tableArea} value={table.area || ''} maxLength={40} onChange={e => setTable(index, 'area', e.target.value)} className="ui-input" />
              <Button variant="secondary" aria-label={`${t.settings.removeTable} ${index + 1}`} onClick={() => set('tables', tables.filter((_, i) => i !== index))}>×</Button>
            </div>
          ))}
          <Button variant="secondary" style={{ justifySelf: 'start' }} onClick={() => set('tables', [...tables, { name: '', area: tables.at(-1)?.area || '' }])}>{t.settings.addTable}</Button>
        </fieldset>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Button type="submit" disabled={saving}>{saving ? t.common.loading : t.common.save}</Button>
        <Button variant="secondary" onClick={() => setWizard(true)}>{t.setup.rerun}</Button>
        {status && <span role="status" style={{ fontSize: '0.85rem', color: status.startsWith(t.common.error) ? 'var(--accent-error)' : 'var(--accent-success)' }}>{status}</span>}
      </div>
    </form>
    {wizard && <SetupWizard open onClose={() => { setWizard(false); setForm(getSession()?.settings || {}); }} />}
    </>
  );
}
// ds-allow-hardcode:end
