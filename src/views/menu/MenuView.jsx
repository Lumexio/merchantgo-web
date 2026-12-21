import { useEffect, useState } from 'react';
import { money } from '../../money.js';
import { listTenantMenuItems, createTenantMenuItem, updateTenantMenuItem, listTenantBranches, copyMenuFrom } from '../../api/merchantgo.js';
import { branchKey, managesLocations, shownName } from '../../screens.js';
import { getSession } from '../../store/auth.js';
import { Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';
import { Plus, X } from 'lucide-react';

const EMPTY_FORM = { name: '', category: '', price: '', notes: '', active: true, option_groups: [] };
// ds-allow-hardcode:start -- same inline field values as the rest of this form; no spacing tokens yet.
const field = { backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none', minWidth: 0 };

/** Priced add-on groups for one menu item, such as Size (required, one) or Extras (several). The server prices them. */
function OptionGroupsEditor({ groups, onChange, t }) {
  const setGroup = (gi, patch) => onChange(groups.map((group, i) => (i === gi ? { ...group, ...patch } : group)));
  const setOption = (gi, oi, patch) => setGroup(gi, { options: groups[gi].options.map((option, i) => (i === oi ? { ...option, ...patch } : option)) });
  return (
    <fieldset style={{ border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '16px', display: 'grid', gap: '12px' }}>
      <legend style={{ padding: '0 6px' }}>{t.menu.addons}</legend>
      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.menu.addonsHint}</p>
      {groups.map((group, gi) => (
        <div key={gi} style={{ display: 'grid', gap: '8px', paddingBottom: '12px', borderBottom: '1px solid var(--border-glass)' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input aria-label={`${t.menu.groupName} ${gi + 1}`} placeholder={t.menu.groupName} value={group.name} maxLength={40} onChange={e => setGroup(gi, { name: e.target.value })} style={{ ...field, flex: 1 }} />
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}><input type="checkbox" checked={group.required} onChange={e => setGroup(gi, { required: e.target.checked })} />{t.menu.required}</label>
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}><input type="checkbox" checked={group.multiple} onChange={e => setGroup(gi, { multiple: e.target.checked })} />{t.menu.multiple}</label>
            <button type="button" className="btn-secondary" onClick={() => onChange(groups.filter((_, i) => i !== gi))}>{t.menu.removeGroup}</button>
          </div>
          {group.options.map((option, oi) => (
            <div key={oi} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '8px' }}>
              <input aria-label={`${t.menu.optionName} ${gi + 1}.${oi + 1}`} placeholder={t.menu.optionName} value={option.name} maxLength={40} onChange={e => setOption(gi, oi, { name: e.target.value })} style={field} />
              <input aria-label={`${t.menu.optionPrice} ${gi + 1}.${oi + 1}`} placeholder={t.menu.optionPrice} type="number" min="0" step="any" value={option.price} onChange={e => setOption(gi, oi, { price: e.target.value })} style={field} />
              <button type="button" aria-label={`${t.menu.removeOption} ${gi + 1}.${oi + 1}`} className="btn-secondary" onClick={() => setGroup(gi, { options: group.options.filter((_, i) => i !== oi) })}>×</button>
            </div>
          ))}
          <button type="button" className="btn-secondary" style={{ justifySelf: 'start' }} onClick={() => setGroup(gi, { options: [...group.options, { name: '', price: '' }] })}>{t.menu.addOption}</button>
        </div>
      ))}
      <button type="button" className="btn-secondary" style={{ justifySelf: 'start' }} onClick={() => onChange([...groups, { name: '', required: false, multiple: false, options: [{ name: '', price: '' }] }])}>{t.menu.addGroup}</button>
    </fieldset>
  );
}
// ds-allow-hardcode:end

// Drops rows the owner left blank; the server validates the rest.
const cleanGroups = groups => groups
  .map(group => ({ ...group, name: group.name.trim(), options: group.options.filter(option => option.name.trim()).map(option => ({ name: option.name.trim(), price: Number(option.price) || 0 })) }))
  .filter(group => group.name || group.options.length);

export default function MenuView() {
  const { t } = useI18n();
  const session = getSession();
  const isAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(session?.role);
  const itemLimit = session?.entitlements?.limits?.menuItems || 25;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchItems = async () => {
    setLoading(true);
    try {
      const data = await listTenantMenuItems();
      setItems(Array.isArray(data) ? data : (data?.items || []));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchItems(); }, []);

  // A new location starts from another location's menu instead of an empty one.
  const multi = managesLocations(session);
  const here = session?.selected_branch || session?.branch_id;
  const [otherBranches, setOtherBranches] = useState([]);
  const [copyFrom, setCopyFrom] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  useEffect(() => {
    if (!multi) return;
    listTenantBranches().then(data => {
      const others = (data?.branches || []).filter(branch => branch.active !== false && branchKey(branch) !== here);
      setOtherBranches(others);
      setCopyFrom(others[0] ? branchKey(others[0]) : '');
    }).catch(() => setOtherBranches([]));
  }, [multi, here]);
  const handleCopy = async () => {
    setCopyStatus('');
    try {
      const { copied, skipped } = await copyMenuFrom(copyFrom);
      setCopyStatus(`${t.menu.copied}: ${copied} · ${t.menu.skipped}: ${skipped}`);
      fetchItems();
    } catch (err) {
      setCopyStatus(err.message);
    }
  };

  const atLimit = items.length >= itemLimit;

  const handleSubmit = async (e) => {
    e.preventDefault();
    // A typo must not save a free (or negative) item; the server applies the same 0 to 10000 rule.
    const price = Number(form.price);
    if (String(form.price).trim() === '' || !Number.isFinite(price) || price < 0 || price > 10000) {
      setError(t.menu.priceRange);
      return;
    }
    setSaving(true); setError('');
    try {
      const payload = { ...form, price, option_groups: cleanGroups(form.option_groups) };
      if (editId) {
        await updateTenantMenuItem(editId, payload);
      } else {
        await createTenantMenuItem(payload);
      }
      setShowForm(false); setForm(EMPTY_FORM); setEditId(null);
      fetchItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (item) => {
    setForm({
      name: item.name || '', category: item.category || '', price: String(item.price || ''), notes: item.notes || '', active: item.active !== false,
      option_groups: (item.option_groups || []).map(group => ({ ...group, options: group.options.map(option => ({ name: option.name, price: String(option.price || '') })) })),
    });
    setEditId(item.$id || item.id);
    setShowForm(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.menu.title}</h1>
        {isAdmin && !atLimit && (
          <button onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }} className="btn-pos" style={{ marginLeft: 'auto', gap: '6px' }}>
            <Plus size={16} /> {t.menu.addItem}
          </button>
        )}
      </div>

      {multi && otherBranches.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t.menu.copyFrom}
            {/* ds-allow-native-select: same native select as the other Settings and menu fields */}
            <select value={copyFrom} onChange={e => setCopyFrom(e.target.value)} style={{ padding: '8px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glass)', backgroundColor: 'var(--glass-overlay)', color: 'var(--text-main)' }}>
              {otherBranches.map(branch => <option key={branchKey(branch)} value={branchKey(branch)}>{shownName(branch.name, t)}</option>)}
            </select>
          </label>
          <button type="button" className="btn-secondary" onClick={handleCopy}>{t.menu.copy}</button>
          {copyStatus && <span role="status" style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>{copyStatus}</span>}
        </div>
      )}

      {atLimit && isAdmin && (
        <div style={{ backgroundColor: 'rgba(var(--primary-rgb, 255, 107, 0), 0.15)', border: '1px solid rgba(var(--primary-rgb, 255, 107, 0), 0.4)', borderRadius: 'var(--radius-md)', padding: '12px 20px', color: 'var(--primary)', marginBottom: '20px', fontSize: '0.85rem' }}>
          {t.menu.limitWarning}
        </div>
      )}

      {showForm && (
        <div className="glass-panel" style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h2 style={{ fontFamily: 'var(--font-mono)' }}>{editId ? t.menu.editTitle : t.menu.addItem}</h2>
            <button onClick={() => setShowForm(false)} aria-label={t.common.close} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', minWidth: '44px', minHeight: '44px', display: 'grid', placeItems: 'center' }}><X size={20} /></button>
          </div>
          {error && <p role="alert" style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{error}</p>}
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
              {[
                { key: 'name', label: t.menu.name, type: 'text', required: true },
                { key: 'category', label: t.menu.category, type: 'text' },
                { key: 'price', label: t.menu.price, type: 'number', required: true, min: 0, max: 10000, step: 'any' },
              ].map(({ key, label, type, required, ...limits }) => (
                <Field key={key} label={label} type={type} value={form[key]} required={required} {...limits} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
              ))}
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                <input type="checkbox" checked={form.active} onChange={e => setForm(f => ({ ...f, active: e.target.checked }))} />
                {t.common.active}
              </label>
            </div>
            <label className="ui-field" style={{ marginBottom: '16px' }}>{t.menu.notes}
              <textarea
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                rows={3}
                style={{ width: '100%', backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem', resize: 'vertical' }}
              />
            </label>
            <OptionGroupsEditor groups={form.option_groups} onChange={option_groups => setForm(f => ({ ...f, option_groups }))} t={t} />
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="submit" className="btn-pos" disabled={saving}>{saving ? t.common.loading : t.common.save}</button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>{t.common.cancel}</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>
      ) : items.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.menu.empty}
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.name}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.menu.category}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.menu.price}</th>
                <th style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 600 }}>{t.common.status}</th>
                {isAdmin && <th style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 600 }}>{t.common.edit}</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={item.$id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ padding: '14px 20px', fontWeight: 600 }}>
                    {item.name}
                    {item.notes && <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{item.notes}</span>}
                    {item.option_groups?.length > 0 && <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{t.menu.addons}: {item.option_groups.map(group => group.name).join(', ')}</span>}
                  </td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{item.category || '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>{money(item.price || 0)}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                    <span style={{ color: item.active !== false ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 600, fontSize: '0.8rem' }}>
                      {item.active !== false ? t.common.active : t.common.inactive}
                    </span>
                  </td>
                  {isAdmin && (
                    <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                      <button onClick={() => openEdit(item)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>{t.common.edit}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
