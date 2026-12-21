import { useCallback, useEffect, useState } from 'react';
import { money } from '../../money.js';
import { merchantGoRequest, refundOrder } from '../../api/merchantgo.js';
import { localDay, timeZone } from '../../dates.js';
import { getSession } from '../../store/auth.js';
import { shownName } from '../../screens.js';
import { useI18n } from '../../locales/index.jsx';
import Receipt from '../../components/Receipt.jsx';
import { askText } from '../../components/ui/index.jsx';

export default function HistoryView() {
  const { t, lang } = useI18n();
  const [from, setFrom] = useState(() => localDay());
  const [orders, setOrders] = useState([]);
  const [reversals, setReversals] = useState([]);
  const canRefund = ['OWNER', 'ADMIN', 'MANAGER'].includes(getSession()?.role);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true); setError('');
    try {
      // Days in this browser's zone, which the server uses to read `from`.
      const data = await merchantGoRequest(`/orders/history?from=${from}&tz=${encodeURIComponent(timeZone())}`);
      setOrders(Array.isArray(data) ? data : (data?.orders || []));
      setReversals(data?.reversals || []);
    } catch (err) {
      setError(err.message);
      setOrders([]);
      setReversals([]);
    } finally {
      setLoading(false);
    }
  }, [from]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const handleRefund = async (order) => {
    // Recording a refund does not move money: a card sale must also be returned on the terminal or in Mercado Pago.
    const card = order.payment_method === 'CARD' || order.payments?.some(part => part.method === 'CARD');
    const reason = await askText(card ? `${t.history.refundPrompt} ${t.history.refundCardNote}` : t.history.refundPrompt, { confirmLabel: t.history.refundAction });
    if (!reason) return;
    try {
      await refundOrder(order.id, reason);
      fetchHistory();
    } catch (err) {
      setError(err.message);
    }
  };

  const cell = { padding: '14px 20px' };
  const gross = orders.reduce((sum, order) => sum + (Number(order.total) || 0), 0);
  const tax = orders.reduce((sum, order) => sum + (Number(order.tax) || 0), 0);
  const tips = orders.reduce((sum, order) => sum + (Number(order.tip) || 0), 0);
  const head = { ...cell, textAlign: 'left', fontWeight: 600 };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.history.title}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t.history.filterLabel}
            <input
              type="date" value={from} onChange={e => setFrom(e.target.value)}
              style={{ backgroundColor: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)', padding: '8px 12px', color: 'var(--text-main)', fontSize: '0.85rem' }}
            />
          </label>
        </div>
      </div>

      {error && <div role="alert" style={{ backgroundColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.15)', border: '1px solid rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', borderRadius: 'var(--radius-md)', padding: '12px 20px', color: 'var(--accent-error)', marginBottom: '16px', fontSize: '0.85rem' }}>{error}</div>}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>
      ) : orders.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.history.empty}
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto' }}>
          <div data-testid="history-summary" style={{ display: 'flex', gap: '24px', flexWrap: 'wrap', padding: '14px 20px', fontSize: '0.9rem' }}>
            <span>{t.dashboard.grossRevenue}: <strong>{money(gross)}</strong></span>
            <span>{t.common.tax}: <strong>{money(tax)}</strong></span>
            <span>{t.common.netSales}: <strong>{money(gross - tax)}</strong></span>
            <span>{t.zreports.tips}: <strong>{money(tips)}</strong></span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.order}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.table}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.items}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.payment}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.server}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.time}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.tax}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.total}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.tip}</th>
                <th style={cell} />
              </tr>
            </thead>
            <tbody>
              {orders.map((order, i) => (
                <tr key={order.id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ padding: '14px 20px', fontFamily: 'monospace', color: 'var(--primary)', fontSize: '0.8rem' }}>#{String(order.id || '').slice(-6)}</td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{shownName(order.table, t) || '—'}</td>
                  <td style={{ padding: '14px 20px' }}>
                    {Array.isArray(order.items) ? order.items.join(', ') : '—'}
                    {order.discount && <div style={{ color: 'var(--accent-success)', fontSize: '0.8rem', marginTop: '4px' }}>{t.discount.action} -{money(order.discount.amount)} ({order.discount.reason}, {order.discount.by_name})</div>}
                    {order.edits?.length > 0 && <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '4px' }} title={order.edits.map(edit => `${edit.before.join(', ')} → ${edit.after.join(', ')}`).join('\n')}>{t.common.editedBy} {[...new Set(order.edits.map(edit => edit.by_name))].join(', ')} ({order.edits.length})</div>}
                  </td>
                  <td style={{ padding: '14px 20px' }}>
                    <span style={{ color: order.payment_method === 'CASH' ? 'var(--accent-success)' : 'var(--accent-card)', fontWeight: 600, fontSize: '0.8rem' }}>
                      {order.payments?.length
                        ? order.payments.map(part => `${part.method === 'CASH' ? t.dashboard.cash : t.dashboard.card} ${money(part.amount)}`).join(' + ')
                        : { CASH: t.dashboard.cash, CARD: t.dashboard.card }[order.payment_method] || '—'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{order.waiter || '—'}</td>
                  <td style={{ padding: '14px 20px', color: 'var(--text-muted)' }}>{order.settled_at ? new Date(order.settled_at).toLocaleTimeString(lang) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', color: 'var(--text-muted)' }}>{order.tax ? money(order.tax) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700 }}>{order.total != null ? money(order.total) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', color: 'var(--text-muted)' }}>{order.tip ? money(order.tip) : '—'}</td>
                  <td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button onClick={() => setReceipt(order)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>{t.receipt.show}</button>
                    {/* Cashed-out sales are closed in a Z-report and cannot be refunded. */}
                    {canRefund && !order.cashed_out_at && (
                      <button onClick={() => handleRefund(order)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', color: 'var(--accent-error)', marginLeft: '8px' }}>{t.history.refundAction}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {receipt && <Receipt order={receipt} settings={getSession()?.settings} onClose={() => setReceipt(null)} />}

      {reversals.length > 0 && (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto', marginTop: '24px' }}>
          <h2 style={{ fontFamily: 'var(--font-mono)', padding: '16px 20px 0' }}>{t.history.reversalsTitle}</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={head}>{t.history.colReason}</th>
                <th style={head}>{t.history.colBy}</th>
                <th style={{ ...head, textAlign: 'right' }}>{t.common.total}</th>
              </tr>
            </thead>
            <tbody>
              {reversals.map(order => (
                <tr key={order.id} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={cell}>
                    <strong style={{ color: 'var(--accent-error)' }}>{t.history[order.reversal]}</strong> #{String(order.id).slice(-6)}: {order.reason}
                  </td>
                  <td style={{ ...cell, color: 'var(--text-muted)' }}>{order.reversed_by_name} {new Date(order.reversed_at).toLocaleTimeString(lang)}</td>
                  <td style={{ ...cell, textAlign: 'right', fontWeight: 700 }}>{money(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
