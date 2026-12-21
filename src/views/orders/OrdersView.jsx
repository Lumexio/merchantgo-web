import { useEffect, useState } from 'react';
import { money } from '../../money.js';
import { merchantGoRequest, voidOrder } from '../../api/merchantgo.js';
import { getSession } from '../../store/auth.js';
import { shownName } from '../../screens.js';
import { useI18n } from '../../locales/index.jsx';
import DiscountDialog from '../../components/DiscountDialog.jsx';
import { askText } from '../../components/ui/index.jsx';

export default function OrdersView() {
  const { t, lang } = useI18n();
  const session = getSession();
  const canViewTotal = ['OWNER', 'ADMIN'].includes(session?.role);
  const canVoid = ['OWNER', 'ADMIN', 'MANAGER'].includes(session?.role);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [discounting, setDiscounting] = useState(null);

  const fetchOrders = async () => {
    setLoading(true); setError('');
    try {
      const data = await merchantGoRequest('/orders/active');
      setOrders(Array.isArray(data) ? data : (data?.orders || []));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVoid = async (order) => {
    const reason = await askText(t.orders.voidPrompt, { confirmLabel: t.orders.voidAction });
    if (!reason) return;
    try {
      await voidOrder(order.id, reason);
      fetchOrders();
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => { 
    fetchOrders(); 
    const t = setInterval(fetchOrders, 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', marginBottom: '24px' }}>{t.orders.title}</h1>
      {error && <p role="alert" style={{ color: 'var(--accent-error)', marginBottom: '16px' }}>{error}</p>}
      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>
      ) : orders.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.orders.noOrders}
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.order}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.table}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.items}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.server}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.time}</th>
                {canViewTotal && <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.total}</th>}
                {canVoid && <th style={{ padding: '14px 20px' }} />}
              </tr>
            </thead>
            <tbody>
              {orders.map((order, i) => (
                <tr key={order.$id || order.id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ padding: '14px 20px', fontFamily: 'monospace', color: 'var(--primary)', fontSize: '0.8rem' }}>#{(order.$id || order.id || '').slice(-6)}</td>
                  <td style={{ padding: '14px 20px', fontWeight: 600 }}>{shownName(order.table, t) || '—'}</td>
                  <td style={{ padding: '14px 20px' }}>
                    {Array.isArray(order.items) ? order.items.map(item => item.name || item).join(', ') : '—'}
                    {order.discount && <div style={{ color: 'var(--accent-success)', fontSize: '0.8rem', marginTop: '4px' }}>{t.discount.action} -{money(order.discount.amount)} ({order.discount.reason})</div>}
                    {order.edits?.length > 0 && <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '4px' }} title={order.edits.map(edit => `${edit.before.join(', ')} → ${edit.after.join(', ')}`).join('\n')}>{t.common.editedBy} {[...new Set(order.edits.map(edit => edit.by_name))].join(', ')} ({order.edits.length})</div>}
                  </td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{order.waiter || '—'}</td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{order.created_at ? new Date(order.created_at).toLocaleTimeString(lang) : '—'}</td>
                  {canViewTotal && <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700 }}>{order.total != null ? money(order.total) : '—'}</td>}
                  {canVoid && (
                    <td style={{ padding: '14px 20px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button onClick={() => setDiscounting(order)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', marginRight: '8px' }}>{t.discount.action}</button>
                      <button onClick={() => handleVoid(order)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--accent-error)' }}>{t.orders.voidAction}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {discounting && <DiscountDialog order={discounting} onClose={() => setDiscounting(null)} onDone={() => { setDiscounting(null); fetchOrders(); }} />}
    </div>
  );
}
