import { useEffect, useState } from 'react';
import { money } from '../../money.js';
import { listTenantMenuItems, createTenantMenuItem, updateTenantMenuItem, listTenantBranches, copyMenuFrom, stockConnectionStatus, listStockProducts } from '../../api/merchantgo.js';
import { branchKey, managesLocations, shownName } from '../../screens.js';
import { getSession } from '../../store/auth.js';
import { Button, Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';
import { Plus, X } from 'lucide-react';

const STOCKMACHINE_APP = import.meta.env.VITE_STOCKMACHINE_APP_URL || 'https://app.stockmachine.online';
const EMPTY_FORM = { name: '', category: '', price: '', notes: '', active: true, option_groups: [], stock_components: [] };
// ds-allow-hardcode:start -- same inline field values as the rest of this form; no spacing tokens yet.

/**
 * What one unit of this item takes from StockMachine when an order is paid, in each product's own unit
 * (0.15 for 150 g of a product counted in kg). Items with nothing here never touch stock.
 */
function StockComponentsEditor({ rows, products, onChange, t }) {
  const setRow = (i, patch) => onChange(rows.map((row, index) => (index === i ? { ...row, ...patch } : row)));
  return (
    <fieldset style={{ border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '16px', display: 'grid', gap: '12px' }}>
      <legend style={{ padding: '0 6px' }}>{t.recipes.title}</legend>
      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.recipes.hint}</p>
      {rows.map((row, i) => (
        <div key={i} className="recipe-row">
          <select aria-label={`${t.recipes.product} ${i + 1}`} value={row.product_id} onChange={e => setRow(i, { product_id: e.target.value })} className="ui-input">
            <option value="">{t.recipes.choose}</option>
            {products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.location}</option>)}
          </select>
          <input aria-label={`${t.recipes.amount} ${i + 1}`} placeholder={t.recipes.amount} type="number" min="0" step="any" value={row.quantity} onChange={e => setRow(i, { quantity: e.target.value })} className="ui-input" />
          <Button variant="secondary" aria-label={`${t.recipes.remove} ${i + 1}`} onClick={() => onChange(rows.filter((_, index) => index !== i))}>×</Button>
        </div>
      ))}
      <Button variant="secondary" style={{ justifySelf: 'start' }} onClick={() => onChange([...rows, { product_id: '', quantity: '1' }])}>{t.recipes.add}</Button>
    </fieldset>
  );
}

/** Rows with a product and an amount above 0, as the server expects them. */
const cleanComponents = rows => rows
  .filter(row => row.product_id && Number(row.quantity) > 0)
  .map(row => ({ product_id: Number(row.product_id), quantity: Number(row.quantity) }));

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
            <input aria-label={`${t.menu.groupName} ${gi + 1}`} placeholder={t.menu.groupName} value={group.name} maxLength={40} onChange={e => setGroup(gi, { name: e.target.value })} className="ui-input" style={{ flex: 1 }} />
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}><input type="checkbox" checked={group.required} onChange={e => setGroup(gi, { required: e.target.checked })} />{t.menu.required}</label>
            <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}><input type="checkbox" checked={group.multiple} onChange={e => setGroup(gi, { multiple: e.target.checked })} />{t.menu.multiple}</label>
            <Button variant="secondary" onClick={() => onChange(groups.filter((_, i) => i !== gi))}>{t.menu.removeGroup}</Button>
          </div>
          {group.options.map((option, oi) => (
            <div key={oi} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '8px' }}>
              <input aria-label={`${t.menu.optionName} ${gi + 1}.${oi + 1}`} placeholder={t.menu.optionName} value={option.name} maxLength={40} onChange={e => setOption(gi, oi, { name: e.target.value })} className="ui-input" />
              <input aria-label={`${t.menu.optionPrice} ${gi + 1}.${oi + 1}`} placeholder={t.menu.optionPrice} type="number" min="0" step="any" value={option.price} onChange={e => setOption(gi, oi, { price: e.target.value })} className="ui-input" />
              <Button variant="secondary" aria-label={`${t.menu.removeOption} ${gi + 1}.${oi + 1}`} onClick={() => setGroup(gi, { options: group.options.filter((_, i) => i !== oi) })}>×</Button>
            </div>
          ))}
          <Button variant="secondary" style={{ justifySelf: 'start' }} onClick={() => setGroup(gi, { options: [...group.options, { name: '', price: '' }] })}>{t.menu.addOption}</Button>
        </div>
      ))}
      <Button variant="secondary" style={{ justifySelf: 'start' }} onClick={() => onChange([...groups, { name: '', required: false, multiple: false, options: [{ name: '', price: '' }] }])}>{t.menu.addGroup}</Button>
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

  // StockMachine products, once the owner has connected it; null hides recipes. Owners and admins edit them,
  // managers only see them (the server enforces both).
  const paid = session?.plan !== 'FREE';
  const canEditRecipes = paid && ['OWNER', 'ADMIN'].includes(session?.role);
  const [stockProducts, setStockProducts] = useState(null);
  useEffect(() => {
    if (!paid || !isAdmin) return;
    // A failing lookup only hides recipes; the menu itself keeps working.
    Promise.resolve()
      .then(stockConnectionStatus)
      .then(status => (status?.connected ? listStockProducts().then(data => setStockProducts(data.products || [])) : null))
      .catch(() => setStockProducts(null));
  }, [paid, isAdmin]);
  // Sold out only for items still on sale; stock_servings is null when StockMachine tracks nothing for the item.
  const soldOut = items.filter(item => item.active !== false && item.stock_servings === 0).length;
  // Cost of one serving from StockMachine's cost prices; null when any product it uses has no cost set there.
  const servingCost = item => {
    let cost = 0;
    for (const component of item.stock_components) {
      const price = stockProducts?.find(product => product.id === component.product_id)?.costPrice;
      if (!(price > 0)) return null;
      cost += price * component.quantity;
    }
    return cost;
  };
  const costLine = item => {
    const cost = servingCost(item);
    if (cost === null) return t.recipes.costMissing;
    const margin = item.price > 0 ? Math.round(((item.price - cost) / item.price) * 100) : null;
    return margin === null ? t.recipes.cost.replace('{cost}', money(cost)) : t.recipes.costMargin.replace('{cost}', money(cost)).replace('{margin}', margin);
  };
  const productName = id => stockProducts?.find(product => product.id === id)?.name ?? `#${id}`;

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
      const payload = { ...form, price, option_groups: cleanGroups(form.option_groups), stock_components: cleanComponents(form.stock_components) };
      // Only an owner or admin with StockMachine connected changes recipes; others keep what is saved.
      if (!(canEditRecipes && stockProducts)) delete payload.stock_components;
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
      name: item.name || '', category: item.category || '', price: String(item.price ?? ''), notes: item.notes || '', active: item.active !== false,
      option_groups: (item.option_groups || []).map(group => ({ ...group, options: group.options.map(option => ({ name: option.name, price: String(option.price || '') })) })),
      stock_components: (item.stock_components || []).map(component => ({ product_id: String(component.product_id), quantity: String(component.quantity) })),
    });
    setEditId(item.$id || item.id);
    setShowForm(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.menu.title}</h1>
        {isAdmin && !atLimit && (
          <Button onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }} style={{ marginLeft: 'auto', gap: '6px' }}>
            <Plus size={16} /> {t.menu.addItem}
          </Button>
        )}
      </div>

      {multi && otherBranches.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>{t.menu.copyFrom}
            {/* ds-allow-native-select: same native select as the other Settings and menu fields */}
            <select value={copyFrom} onChange={e => setCopyFrom(e.target.value)} className="ui-input ui-sm">
              {otherBranches.map(branch => <option key={branchKey(branch)} value={branchKey(branch)}>{shownName(branch.name, t)}</option>)}
            </select>
          </label>
          <Button variant="secondary" onClick={handleCopy}>{t.menu.copy}</Button>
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
            <button type="button" onClick={() => setShowForm(false)} aria-label={t.common.close} className="ui-icon"><X size={20} /></button>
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
                className="ui-input"
                style={{ resize: 'vertical' }}
              />
            </label>
            <OptionGroupsEditor groups={form.option_groups} onChange={option_groups => setForm(f => ({ ...f, option_groups }))} t={t} />
            {canEditRecipes && stockProducts && (
              <StockComponentsEditor rows={form.stock_components} products={stockProducts} onChange={stock_components => setForm(f => ({ ...f, stock_components }))} t={t} />
            )}
            <div style={{ display: 'flex', gap: '12px' }}>
              <Button type="submit" disabled={saving}>{saving ? t.common.loading : t.common.save}</Button>
              <Button variant="secondary" onClick={() => setShowForm(false)}>{t.common.cancel}</Button>
            </div>
          </form>
        </div>
      )}

      {soldOut > 0 && (
        <div role="status" data-test="sold-out-banner" className="glass-panel" style={{ padding: '14px 20px', marginBottom: '16px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', borderColor: 'var(--accent-error)' }}>
          <span style={{ flex: 1 }}>{t.recipes.soldOutBanner.replace('{count}', soldOut)}</span>
          <a href={STOCKMACHINE_APP} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', fontWeight: 600 }}>{t.recipes.restock}</a>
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
                    {stockProducts && item.stock_components?.length > 0 && (
                      <span data-test="stock-uses" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {t.recipes.uses}: {item.stock_components.map(component => `${productName(component.product_id)} × ${component.quantity}`).join(', ')}
                      </span>
                    )}
                    {canEditRecipes && stockProducts && item.stock_components?.length > 0 && (
                      <span data-test="stock-cost" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{costLine(item)}</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{item.category || '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>{money(item.price || 0)}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                    {item.active !== false && item.stock_servings === 0 ? (
                      <span data-test="sold-out" style={{ color: 'var(--accent-error)', fontWeight: 600, fontSize: '0.8rem' }}>{t.recipes.soldOut}</span>
                    ) : (
                      <span style={{ color: item.active !== false ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 600, fontSize: '0.8rem' }}>
                        {item.active !== false ? t.common.active : t.common.inactive}
                      </span>
                    )}
                    {item.active !== false && item.stock_servings > 0 && (
                      <span data-test="servings-left" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>{t.recipes.left.replace('{count}', item.stock_servings)}</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                      <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>{t.common.edit}</Button>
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
