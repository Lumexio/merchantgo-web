import { useEffect, useState } from 'react';
import { money } from '../../money.js';
import { listTenantReports, merchantGoRequest } from '../../api/merchantgo.js';
import { getSession } from '../../store/auth.js';
import { useI18n } from '../../locales/index.jsx';
import { ask } from '../../components/ui/index.jsx';

export default function ZReportsView() {
  const { t, lang } = useI18n();
  const session = getSession();
  const isAdmin = ['OWNER', 'ADMIN'].includes(session?.role);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [corteError, setCorteError] = useState('');

  const fetchReports = async () => {
    setLoading(true);
    try {
      const data = await listTenantReports();
      setReports(Array.isArray(data) ? data : (data?.reports || []));
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReports(); }, []);

  const handleCorte = async () => {
    if (!await ask(t.zreports.confirmCorte, { confirmLabel: t.zreports.triggerCorte })) return;
    setRunning(true); setTicket(null); setCorteError('');
    try {
      const res = await merchantGoRequest('/orders/corte-de-caja', {
        method: 'POST',
        body: JSON.stringify({ type: 'GENERAL' }),
      });
      setTicket(res.z_report_ticket);
      fetchReports();
    } catch (err) {
      setCorteError(err.message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.zreports.title}</h1>
        {isAdmin && (
          <button onClick={handleCorte} disabled={running} className="btn-pos" style={{ marginLeft: 'auto' }}>
            {running ? t.common.loading : t.zreports.triggerCorte}
          </button>
        )}
      </div>

      {corteError && (
        <div style={{ backgroundColor: 'rgba(var(--accent-error-rgb, 255, 77, 77),0.15)', border: '1px solid rgba(var(--accent-error-rgb, 255, 77, 77),0.4)', borderRadius: 'var(--radius-md)', padding: '16px', marginBottom: '24px', color: 'var(--accent-error)', fontSize: '0.85rem' }}>
          {corteError}
        </div>
      )}

      {ticket && (
        <div className="glass-panel" style={{ marginBottom: '24px', border: '1px solid rgba(0,255,102,0.3)' }}>
          <h2 style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-success)', marginBottom: '16px' }}>{t.zreports.generated}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '0.9rem' }}>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.common.type}: </span><strong>{ticket.type}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.common.status}: </span><strong style={{ color: 'var(--accent-success)' }}>{ticket.status}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.ordersClosed}: </span><strong>{ticket.total_orders_closed}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.dashboard.grossRevenue}: </span><strong style={{ color: 'var(--primary)' }}>{money(ticket.gross_revenue || 0)}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.common.tax}: </span><strong>{money(ticket.tax_collected || 0)}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.common.netSales}: </span><strong>{money(ticket.net_sales ?? ticket.gross_revenue ?? 0)}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.dashboard.cash}: </span><strong style={{ color: 'var(--accent-success)' }}>{money(ticket.payment_breakdown?.cash || 0)}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.dashboard.card}: </span><strong style={{ color: 'var(--accent-card)' }}>{money(ticket.payment_breakdown?.card || 0)}</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.discounts}: </span><strong>{ticket.discounts?.count ?? 0} ({money(ticket.discounts?.total || 0)})</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.tips}: </span><strong>{money(ticket.tips?.total || 0)} ({t.dashboard.cash} {money(ticket.tips?.cash || 0)}, {t.dashboard.card} {money(ticket.tips?.card || 0)})</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.voids}: </span><strong>{ticket.voids?.count ?? 0} ({money(ticket.voids?.total || 0)})</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.refunds}: </span><strong>{ticket.refunds?.count ?? 0} ({money(ticket.refunds?.total || 0)})</strong></div>
            <div><span style={{ color: 'var(--text-muted)' }}>{t.zreports.generatedAt}: </span><strong>{ticket.generated_at ? new Date(ticket.generated_at).toLocaleString(lang) : '—'}</strong></div>
          </div>
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>
      ) : reports.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
          {t.zreports.noReports}
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ backgroundColor: 'var(--glass-overlay)' }}>
              <tr style={{ color: 'var(--text-muted)' }}>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.zreports.generatedAt}</th>
                <th style={{ padding: '14px 20px', textAlign: 'left', fontWeight: 600 }}>{t.common.type}</th>
                <th style={{ padding: '14px 20px', textAlign: 'center', fontWeight: 600 }}>{t.dashboard.reportOrders}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.dashboard.cash}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.dashboard.card}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.tax}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.common.netSales}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.zreports.discounts}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.zreports.tips}</th>
                <th style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 600 }}>{t.dashboard.grossRevenue}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((report, i) => (
                <tr key={report.$id || i} style={{ borderTop: '1px solid var(--border-glass)' }}>
                  <td style={{ padding: '14px 20px' }}>{report.generated_at ? new Date(report.generated_at).toLocaleString(lang) : '—'}</td>
                  <td style={{ padding: '14px 20px', color: 'var(--primary)', fontWeight: 600 }}>{report.type || 'GENERAL'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'center' }}>{report.total_orders_closed ?? '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', color: 'var(--accent-success)' }}>{report.payment_breakdown?.cash != null ? money(report.payment_breakdown.cash) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', color: 'var(--accent-card)' }}>{report.payment_breakdown?.card != null ? money(report.payment_breakdown.card) : '—'}</td>
                  {/* Reports from before tax existed have no tax fields. */}
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>{report.tax_collected != null ? money(report.tax_collected) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>{report.net_sales != null ? money(report.net_sales) : '—'}</td>
                  {/* Reports from before discounts and tips existed have neither. */}
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>{report.discounts ? money(report.discounts.total) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right' }}>{report.tips ? money(report.tips.total) : '—'}</td>
                  <td style={{ padding: '14px 20px', textAlign: 'right', fontWeight: 700 }}>{report.gross_revenue != null ? money(report.gross_revenue) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
