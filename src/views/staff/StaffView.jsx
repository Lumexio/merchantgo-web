import { useEffect, useState } from 'react';
import { listTenantStaff, createTenantStaff, updateTenantStaff, getStationCode, listTenantBranches } from '../../api/merchantgo.js';
import { branchKey, managesLocations, shownName } from '../../screens.js';
import { getSession } from '../../store/auth.js';
import { Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';
import { Link } from 'react-router-dom';
import { Plus, X } from 'lucide-react';

// Highest first. The backend only lets people assign roles below their own; this list mirrors that.
const ROLE_ORDER = ['OWNER', 'ADMIN', 'MANAGER', 'CASHIER', 'SERVER'];
const EMPTY_FORM = { name: '', role: 'SERVER', active: true, pin: '', branchId: '' };

export default function StaffView() {
  const { t } = useI18n();
  const session = getSession();
  const isAdmin = ['OWNER', 'ADMIN', 'MANAGER'].includes(session?.role);
  const usesPins = Boolean(session?.entitlements?.features?.includes('SHARED_STAFF_PIN'));
  const assignableRoles = ROLE_ORDER.slice(ROLE_ORDER.indexOf(session?.role) + 1);
  const canEdit = (member) => isAdmin && assignableRoles.includes(member.role);
  const [staff, setStaff] = useState([]);
  const [limit, setLimit] = useState(null);
  const [accountType, setAccountType] = useState(session?.entitlements?.accountType);
  const [stationCode, setStationCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const data = await listTenantStaff();
      setStaff(Array.isArray(data) ? data : (data?.staff || []));
      if (data?.limit != null) setLimit(data.limit);
      if (data?.account_type) setAccountType(data.account_type);
    } catch (err) {
      setError(err.message);
      setStaff([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStaff();
    if (isAdmin && usesPins) {
      getStationCode().then(data => setStationCode(data?.code || '')).catch(err => setError(err.message));
    }
  }, []);

  // Staff work at one location; owners and admins of several locations choose which.
  const [branches, setBranches] = useState([]);
  const multi = managesLocations(session);
  useEffect(() => {
    if (!multi) return;
    listTenantBranches().then(data => setBranches((data?.branches || []).filter(branch => branch.active !== false))).catch(() => setBranches([]));
  }, [multi]);
  const branchName = id => branches.find(branch => branchKey(branch) === id)?.name || '';

  const staffLimit = limit ?? session?.entitlements?.limits?.staff ?? 1;
  const atLimit = staff.length >= staffLimit;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true); setError('');
    const { pin, branchId, ...fields } = form;
    const rest = branches.length > 1 && branchId ? { ...fields, branchId } : fields;
    // A blank PIN on edit keeps the current one.
    const payload = usesPins && pin ? { ...rest, pin } : rest;
    try {
      if (editId) {
        await updateTenantStaff(editId, payload);
      } else {
        await createTenantStaff(payload);
      }
      setShowForm(false); setForm(EMPTY_FORM); setEditId(null);
      fetchStaff();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (member) => {
    setForm({ name: member.name || '', role: member.role || 'SERVER', active: member.active !== false, pin: '', branchId: member.branch_id || '' });
    setEditId(member.id || member.$id);
    setShowForm(true);
  };

  const inputStyle = { backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '10px 14px', color: 'var(--text-main)', fontSize: '0.9rem', outline: 'none' };
  const cell = { padding: '14px 20px' };
  const head = { ...cell, textAlign: 'left', fontWeight: 600 };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.staff.title}</h1>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{staff.length} / {staffLimit}</span>
        {isAdmin && !atLimit && (
          <button onClick={() => { setForm(EMPTY_FORM); setEditId(null); setShowForm(true); }} className="btn-pos" style={{ marginLeft: 'auto' }}>
            <Plus size={16} /> {t.staff.add}
          </button>
        )}
      </div>

      {stationCode && (
        <div className="glass-panel" style={{ marginBottom: '24px' }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.staff.stationCode}</span>
          <div data-testid="station-code" style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', fontWeight: 800, letterSpacing: '0.15em', color: 'var(--primary)' }}>
            {stationCode}
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '8px' }}>{t.staff.stationHint}</p>
        </div>
      )}

      {accountType === 'solo' && session?.plan !== 'FREE' ? (
        <div className="glass-panel" style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px' }}>
          <span>{t.staff.soloNotice}</span>
          <Link to="/profile" className="btn-secondary" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>{t.staff.soloAction}</Link>
        </div>
      ) : atLimit && (
        <div style={{ backgroundColor: 'rgba(var(--primary-rgb, 255, 107, 0), 0.15)', border: '1px solid rgba(var(--primary-rgb, 255, 107, 0), 0.4)', borderRadius: 'var(--radius-md)', padding: '12px 20px', color: 'var(--primary)', marginBottom: '20px', fontSize: '0.85rem' }}>
          {t.staff.limitWarning}
        </div>
      )}

      {showForm && (
        <div className="glass-panel" style={{ marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 style={{ fontFamily: 'var(--font-mono)' }}>{editId ? t.staff.editTitle : t.staff.addTitle}</h2>
            <button onClick={() => setShowForm(false)} aria-label={t.common.close} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', minWidth: '44px', minHeight: '44px', display: 'grid', placeItems: 'center' }}><X size={20} /></button>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '16px' }}>
            {usesPins ? t.staff.pinHint : t.staff.profileHint}
          </p>
          {error && <p role="alert" style={{ color: 'var(--accent-error)', fontSize: '0.85rem', marginBottom: '12px' }}>{error}</p>}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Field label={t.staff.name} value={form.name} required onChange={e => setForm(current => ({ ...current, name: e.target.value }))} />
            <label className="ui-field">{t.staff.colRole}
              <select value={form.role} onChange={e => setForm(current => ({ ...current, role: e.target.value }))}
                style={{ ...inputStyle, backgroundColor: 'var(--bg-dark)' }}>
                {assignableRoles.map(role => <option key={role} value={role}>{t.roles[role] || role}</option>)}
              </select>
            </label>
            {branches.length > 1 && (
              <label className="ui-field">{t.staff.location}
                {/* ds-allow-native-select: same native select as the role field above */}
                <select value={form.branchId || session?.selected_branch || session?.branch_id || ''} onChange={e => setForm(current => ({ ...current, branchId: e.target.value }))}
                  style={{ ...inputStyle, backgroundColor: 'var(--bg-dark)' }}>
                  {branches.map(branch => <option key={branchKey(branch)} value={branchKey(branch)}>{shownName(branch.name, t)}</option>)}
                </select>
              </label>
            )}
            {usesPins && (
              <Field
                label={editId ? t.staff.pinKeep : t.staff.pin}
                type="password" inputMode="numeric" autoComplete="new-password" pattern="\d{4}"
                value={form.pin}
                onChange={e => setForm(current => ({ ...current, pin: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
              />
            )}
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              <input type="checkbox" checked={form.active} onChange={e => setForm(current => ({ ...current, active: e.target.checked }))} />
              {t.staff.active}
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
      ) : staff.length === 0 && !error ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.staff.empty}
        </div>
      ) : staff.length > 0 ? (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={head}>{t.staff.colName}</th>
                <th style={head}>{t.staff.colRole}</th>
                <th style={head}>{t.staff.colBranch}</th>
                {usesPins && <th style={{ ...head, textAlign: 'center' }}>{t.staff.colPin}</th>}
                <th style={{ ...head, textAlign: 'center' }}>{t.staff.colStatus}</th>
                {isAdmin && <th style={{ ...head, textAlign: 'center' }}>{t.staff.edit}</th>}
              </tr>
            </thead>
            <tbody>
              {staff.map((member, i) => (
                <tr key={member.id || member.$id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ ...cell, fontWeight: 600 }}>{member.name}</td>
                  <td style={{ ...cell, color: 'var(--primary)' }}>{t.roles[member.role] || member.role}</td>
                  <td style={{ ...cell, color: 'var(--text-muted)' }}>{branchName(member.branch_id) || member.branch_id || member.branchId || ''}</td>
                  {usesPins && (
                    <td style={{ ...cell, textAlign: 'center', color: 'var(--text-muted)' }}>
                      {member.role === 'OWNER' ? '' : member.has_pin ? t.staff.pinSet : t.staff.pinMissing}
                    </td>
                  )}
                  <td style={{ ...cell, textAlign: 'center' }}>
                    <span style={{ color: member.active !== false ? 'var(--accent-success)' : 'var(--accent-error)', fontWeight: 600, fontSize: '0.8rem' }}>
                      {member.active !== false ? t.staff.active : t.staff.inactive}
                    </span>
                  </td>
                  {isAdmin && (
                    <td style={{ ...cell, textAlign: 'center' }}>
                      {canEdit(member) && (
                        <button onClick={() => openEdit(member)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>{t.staff.edit}</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {error && !loading && staff.length === 0 && (
        <div role="alert" className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--accent-error)' }}>
          {error}
        </div>
      )}
    </div>
  );
}
