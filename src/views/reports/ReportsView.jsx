import { useEffect, useState } from 'react';
import { money } from '../../money.js';
import { salesReport } from '../../api/merchantgo.js';
import { downloadCsv } from '../../csv.js';
import { Button, Field } from '../../components/ui/index.jsx';
import { useI18n } from '../../locales/index.jsx';

// A date in this browser's zone as YYYY-MM-DD, `days` before today.
const localDay = (days = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const clockHour = hour => `${String(hour).padStart(2, '0')}:00`;

// ds-allow-hardcode:start -- same inline table values as History and Z-Reports; no table component yet.
const cell = { padding: '12px 16px', textAlign: 'left' };
const right = { ...cell, textAlign: 'right' };

// The first `textColumns` columns hold words; the rest hold numbers and align right.
function Section({ title, headers, rows, onExport, exportLabel, textColumns = 1 }) {
  return (
    <section className="glass-panel" style={{ padding: 0, overflowX: 'auto', marginBottom: '24px' }} aria-label={title}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px' }}>
        <h2 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.1rem', margin: 0 }}>{title}</h2>
        <Button variant="secondary" onClick={onExport} style={{ marginLeft: 'auto' }}>{exportLabel}</Button>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
        <thead style={{ backgroundColor: 'var(--glass-overlay)', color: 'var(--text-muted)' }}>
          <tr>{headers.map((header, i) => <th key={header} scope="col" style={i < textColumns ? cell : right}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} style={{ borderTop: '1px solid var(--border-glass)' }}>
              {row.map((value, i) => <td key={i} style={i < textColumns ? { ...cell, fontWeight: i ? 400 : 600 } : right}>{value}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Sales by item, category and hour for a date range, each exportable as CSV for a spreadsheet or accountant. */
export default function ReportsView() {
  const { t, lang } = useI18n();
  const [from, setFrom] = useState(() => localDay(6));
  const [to, setTo] = useState(() => localDay());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const badRange = !from || !to || from > to;

  useEffect(() => {
    if (badRange) return;
    let current = true;
    setLoading(true);
    setError('');
    salesReport(from, to)
      .then(data => { if (current) setReport(data.report); })
      .catch(err => { if (current) setError(err.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [from, to, badRange]);

  const r = t.reports;
  const category = name => name || r.uncategorized;
  const hourLabel = hour => new Intl.DateTimeFormat(lang, { hour: 'numeric' }).format(new Date(2000, 0, 1, hour));
  const file = kind => `merchantgo-sales-${kind}-${from}-to-${to}.csv`;
  const hours = report?.hours.filter(hour => hour.orders) || [];

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', marginRight: 'auto' }}>{r.title}</h1>
        <Field label={r.from} type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} error={badRange ? r.range : undefined} />
        <Field label={r.to} type="date" value={to} min={from} onChange={e => setTo(e.target.value)} />
      </div>

      {error && <p role="alert" style={{ color: 'var(--accent-error)', marginBottom: '16px' }}>{error}</p>}
      {loading && !badRange && <p role="status" style={{ color: 'var(--text-muted)' }}>{t.common.loading}</p>}

      {!loading && report && !badRange && (
        report.orders === 0 ? (
          <div className="glass-panel" style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>{r.empty}</div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: '24px', marginBottom: '8px' }}>
              <p><span style={{ color: 'var(--text-muted)' }}>{r.orders}: </span><strong>{report.orders}</strong></p>
              <p><span style={{ color: 'var(--text-muted)' }}>{r.gross}: </span><strong>{money(report.gross)}</strong></p>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '24px' }}>{r.note.replace('{zone}', report.time_zone)}</p>

            <Section
              title={r.byItem} exportLabel={r.export} textColumns={2}
              headers={[r.item, r.category, r.qty, r.sales]}
              rows={report.items.map(row => [row.name, category(row.category), row.qty, money(row.sales)])}
              onExport={() => downloadCsv(file('by-item'), [[r.item, r.category, r.qty, r.sales], ...report.items.map(row => [row.name, category(row.category), row.qty, row.sales.toFixed(2)])])}
            />
            <Section
              title={r.byCategory} exportLabel={r.export}
              headers={[r.category, r.qty, r.sales]}
              rows={report.categories.map(row => [category(row.category), row.qty, money(row.sales)])}
              onExport={() => downloadCsv(file('by-category'), [[r.category, r.qty, r.sales], ...report.categories.map(row => [category(row.category), row.qty, row.sales.toFixed(2)])])}
            />
            <Section
              title={r.byHour} exportLabel={r.export}
              headers={[r.hour, r.orders, r.qty, r.sales]}
              rows={hours.map(row => [hourLabel(row.hour), row.orders, row.qty, money(row.sales)])}
              onExport={() => downloadCsv(file('by-hour'), [[r.hour, r.orders, r.qty, r.sales], ...report.hours.map(row => [clockHour(row.hour), row.orders, row.qty, row.sales.toFixed(2)])])}
            />
          </>
        )
      )}
    </div>
  );
}
// ds-allow-hardcode:end
