import { useEffect, useState } from 'react';
import { connectStockMachine, disconnectStockMachine, stockConnectionStatus } from '../../api/merchantgo.js';
import { useI18n } from '../../locales/index.jsx';
import { Button, ask, notify } from '../../components/ui/index.jsx';

/**
 * StockMachine: the owner pastes the key StockMachine showed, then each menu item lists what it uses from stock.
 * The key stays on the server; paid orders take stock as they are settled, and refunds give it back.
 */
const STOCKMACHINE_SIGNUP = `${import.meta.env.VITE_STOCKMACHINE_APP_URL || 'https://app.stockmachine.online'}/register`;

export default function StockMachineSync() {
  const { t, lang } = useI18n();
  const s = t.stockSync;
  const [status, setStatus] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => stockConnectionStatus().then(setStatus).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);

  const run = async action => {
    setBusy(true); setError('');
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const connect = () => run(async () => {
    await connectStockMachine(key.trim());
    setKey('');
    notify(s.connectedNotice, 'success');
    await load();
  });
  const disconnect = () => run(async () => {
    if (!(await ask(s.disconnectConfirm, { danger: true, confirmLabel: s.disconnect }))) return;
    await disconnectStockMachine();
    await load();
  });

  // ds-allow-hardcode:start -- same inline spacing as the other Settings sections; no spacing tokens yet.
  const muted = { color: 'var(--text-muted)', fontSize: '0.85rem' };
  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      <p style={muted}>{s.intro}</p>
      {error && <p role="alert" style={{ color: 'var(--accent-error)', fontSize: '0.85rem' }}>{error}</p>}
      {status?.connected ? (
        <>
          <p data-test="stock-connected">{s.connected.replace('{date}', new Date(status.connected_at).toLocaleDateString(lang))}</p>
          {status.pending > 0 && <p style={muted}>{s.pending.replace('{count}', status.pending)}</p>}
          {status.last_error && <p role="status" style={{ color: 'var(--accent-error)', fontSize: '0.85rem' }}>{s.lastError.replace('{error}', status.last_error)}</p>}
          <div><Button variant="secondary" onClick={disconnect} disabled={busy}>{s.disconnect}</Button></div>
        </>
      ) : status && (
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            aria-label={s.keyLabel}
            placeholder="smk_…"
            value={key}
            onChange={e => setKey(e.target.value)}
            className="ui-input"
            autoComplete="off"
            spellCheck={false}
            style={{ flex: 1, minWidth: '240px', fontFamily: 'var(--font-mono)' }}
          />
          <Button onClick={connect} disabled={busy || !key.trim()}>{s.connect}</Button>
          <p data-test="stock-signup" style={{ ...muted, flexBasis: '100%', margin: 0 }}>
            {s.noAccount} <a href={STOCKMACHINE_SIGNUP} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)' }}>{s.tryFree}</a>
          </p>
        </div>
      )}
    </div>
  );
  // ds-allow-hardcode:end
}
