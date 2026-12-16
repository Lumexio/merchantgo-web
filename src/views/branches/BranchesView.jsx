import { useEffect, useState } from 'react';
import { listTenantBranches, createTenantBranch, updateTenantBranch, branchSalesReport } from '../../api/merchantgo.js';
import { money } from '../../money.js';
import { managesLocations } from '../../screens.js';

/** Sales per location and in total since a day; owners and admins on a plan with several locations. */
function BranchReport({ t }) {
  const [from, setFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    branchSalesReport(from).then(setReport).catch(err => { setReport(null); setError(err.message); });
  }, [from]);
  const cell = { padding: '12px 16px', textAlign: 'right' };
  const row = (name, data, bold) => (
    <tr key={name} style={{ borderTop: '1px solid var(--border-glass)', fontWeight: bold ? 700 : 400 }}>
      <td style={{ ...cell, textAlign: 'left' }}>{name}</td>
      <td style={cell}>{data.orders}</td>
      <td style={cell}>{money(data.gross)}</td>
      <td style={cell}>{money(data.cash)}</td>
      <td style={cell}>{money(data.card)}</td>
      <td style={cell}>{money(data.tax)}</td>
      <td style={cell}>{money(data.tips)}</td>
    </tr>
  );
  return (
    <section className="glass-panel" style={{ padding: 0, overflow: 'hidden', marginBottom: '24px' }} aria-labelledby="branch-report-title">
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap' }}>
        <h3 id="branch-report-title" style={{ fontFamily: 'Outfit', margin: 0 }}>{t.branches.report}</h3>
        <label style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.history.filterLabel}
          <input type="date" value={from} onChange={e => setFrom(e.target.value)} style={{ backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '6px 10px', color: 'var(--text-main)' }} />
        </label>
      </div>
      {error && <p role="alert" style={{ padding: '0 16px', color: 'var(--accent-error)' }}>{error}</p>}
      {report && (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
          <thead style={{ backgroundColor: 'var(--glass-overlay)', color: 'var(--text-muted)' }}>
            <tr>
              <th style={{ ...cell, textAlign: 'left' }}>{t.branches.name}</th>
              <th style={cell}>{t.zreports.ordersClosed}</th>
              <th style={cell}>{t.dashboard.grossRevenue}</th>
              <th style={cell}>{t.dashboard.cash}</th>
              <th style={cell}>{t.dashboard.card}</th>
              <th style={cell}>{t.common.tax}</th>
              <th style={cell}>{t.zreports.tips}</th>
            </tr>
          </thead>
          <tbody>
            {report.branches.map(branch => row(branch.name, branch))}
            {row(t.branches.total, report.total, true)}
          </tbody>
        </table>
      )}
    </section>
  );
}
import { getSession } from '../../store/auth.js';
import { useI18n } from '../../locales/index.jsx';
import { Plus, X } from 'lucide-react';

const EMPTY_FORM = { name: '', active: true };

export default function BranchesView() {
  const { t } = useI18n();
  const session = getSession();
  const isAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(session?.role);
  const [branches, setBranches] = useState([]);
  const [limit, setLimit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchBranches = async () => {
    setLoading(true);
    try {
      const data = await listTenantBranches();
      setBranches(Array.isArray(data) ? data : (data?.branches || []));
      if (data?.limit != null) setLimit(data.limit);
    } catch (err) {
      setError(err.message);
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBranches(); }, []);

  const branchLimit = limit ?? session?.entitlements?.limits?.branches ?? 1;
  const atLimit = branches.length >= branchLimit;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      if (editId) {
        await updateTenantBranch(editId, form);
      } else {
        await createTenantBranch(form);
      }
      setShowForm(false); setForm(EMPTY_FORM); setEditId(null);
      fetchBranches();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (branch) => {
    setForm({ name: branch.name || '', active: branch.active !== false });
    setEditId(branch.$id || branch.id || branch.branch_id);
    setShowForm(true);
  };

  return (
    <div>
      {managesLocations(session) && <BranchReport t={t} />}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h2 style={{ fontFamily: 'Outfit', fontSize: '1.6rem' }}>{t.nav.branches}</h2>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{branches.length} / {branchLimit}</span>
        {isAdmin && !atLimit && (
          <button onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }} className="btn-pos" style={{ marginLeft: 'auto' }}>
            <Plus size={16} /> {t.branches.add}
          </button>
        )}
      </div>

      {atLimit && (
        <div style={{ backgroundColor: 'rgba(var(--primary-rgb, 255, 107, 0), 0.15)', border: '1px solid rgba(var(--primary-rgb, 255, 107, 0), 0.4)', borderRadius: 'var(--radius-md)', padding: '12px 20px', color: 'var(--primary)', marginBottom: '20px', fontSize: '0.85rem' }}>
          {t.branches.limitWarning}
        </div>
      )}

      {showForm && (
        <div className="glass-panel" style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 style={{ fontFamily: 'Outfit' }}>{editId ? t.branches.editTitle : t.branches.add}</h3>
            <button onClick={() => setShowForm(false)} aria-label={t.common.close} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={20} /></button>
          </div>
          {error && <p style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{error}</p>}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <input
              type="text" placeholder={t.branches.name} aria-label={t.branches.name} value={form.name} required
              onChange={e => setForm(current => ({ ...current, name: e.target.value }))}
              style={{ backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' }}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              <input type="checkbox" checked={form.active} onChange={e => setForm(current => ({ ...current, active: e.target.checked }))} />
              {t.common.active}
            </label>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button type="submit" className="btn-pos" disabled={saving}>{saving ? t.common.loading : t.common.save}</button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>{t.common.cancel}</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>
      ) : branches.length === 0 && !error ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.branches.empty}
        </div>
      ) : branches.length > 0 ? (
        <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.name}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.branches.id}</th>
                <th style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 600 }}>{t.common.status}</th>
                {isAdmin && <th style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 600 }}>{t.common.edit}</th>}
              </tr>
            </thead>
            <tbody>
              {branches.map((branch, i) => (
                <tr key={branch.$id || branch.id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ padding: '14px 20px', fontWeight: 600 }}>{branch.name}</td>
                  <td style={{ padding: '14px 20px', fontFamily: 'monospace', color: 'var(--text-muted)', fontSize: '0.8rem' }}>{branch.$id || branch.id || branch.branch_id}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                    <span style={{ color: branch.active !== false ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 600, fontSize: '0.8rem' }}>
                      {branch.active !== false ? t.common.active : t.common.inactive}
                    </span>
                  </td>
                  {isAdmin && (
                    <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                      <button onClick={() => openEdit(branch)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>{t.common.edit}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {error && !loading && branches.length === 0 && (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--accent-error)' }}>
          {error}
        </div>
      )}
    </div>
  );
}
