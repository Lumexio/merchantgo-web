import { useEffect, useState } from 'react';
import { connectMercadoPago, disconnectMercadoPago, enableTerminalPosMode, listCardTerminals, mercadoPagoStatus } from '../../api/merchantgo.js';
import { getSession } from '../../store/auth.js';
import { useI18n } from '../../locales/index.jsx';
import { Button, ask, notify } from '../../components/ui/index.jsx';

/**
 * Mercado Pago Point: the owner connects the restaurant's account, then sets each terminal to POS mode.
 * Registers pick their terminal in their own settings. The server checks every role again.
 */
export default function CardTerminals() {
  const { t, lang } = useI18n();
  const m = t.terminals;
  const isOwner = getSession()?.role === 'OWNER';
  const [status, setStatus] = useState(null);
  const [terminals, setTerminals] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Back from Mercado Pago: say how it went once, then drop the flag from the address.
    const params = new URLSearchParams(window.location.search);
    const result = params.get('mercadoPago');
    if (result) {
      notify(result === 'connected' ? m.connectedNotice : m.failedNotice, result === 'connected' ? 'success' : 'error');
      params.delete('mercadoPago');
      window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}`);
    }
    mercadoPagoStatus().then(setStatus).catch(err => setError(err.message));
  }, [m.connectedNotice, m.failedNotice]);

  const run = async (key, action) => {
    setBusy(key); setError('');
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(''); }
  };

  const loadTerminals = () => run('list', async () => setTerminals((await listCardTerminals()).terminals));
  const setUp = id => run(id, async () => {
    await enableTerminalPosMode(id);
    notify(m.setUpDone, 'success');
    setTerminals(current => current.map(terminal => (terminal.id === id ? { ...terminal, operating_mode: 'PDV' } : terminal)));
  });
  const disconnect = () => run('disconnect', async () => {
    if (!(await ask(m.disconnectConfirm, { danger: true, confirmLabel: m.disconnect }))) return;
    await disconnectMercadoPago();
    setStatus(current => ({ ...current, connected: false, connectedAt: null }));
    setTerminals(null);
  });

  // ds-allow-hardcode:start -- same inline spacing as the other Settings sections; no spacing tokens yet.
  const muted = { color: 'var(--text-muted)', fontSize: '0.85rem' };
  return (
    <div style={{ display: 'grid', gap: '12px' }}>
      <p style={muted}>{m.intro}</p>
      {status && !status.configured && <p style={muted}>{m.notConfigured}</p>}
      {status?.configured && !status.connected && (isOwner
        ? <div><Button onClick={() => run('connect', connectMercadoPago)} disabled={busy !== ''}>{m.connect}</Button></div>
        : <p style={muted}>{m.ownerOnly}</p>)}
      {status?.connected && (
        <>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <p>{m.connected.replace('{date}', new Date(status.connectedAt).toLocaleDateString(lang))}</p>
            <Button variant="secondary" onClick={loadTerminals} disabled={busy !== ''}>{m.loadTerminals}</Button>
            {isOwner && <Button variant="secondary" onClick={disconnect} disabled={busy !== ''}>{m.disconnect}</Button>}
          </div>
          {terminals && terminals.length === 0 && <p style={muted}>{m.noTerminals}</p>}
          {terminals && terminals.length > 0 && (
            <ul style={{ listStyle: 'none', display: 'grid', gap: '8px' }} aria-label={m.title}>
              {terminals.map(terminal => (
                <li key={terminal.id} style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', border: '1px solid var(--border-glass)' }}>
                  <code style={{ fontFamily: 'var(--font-mono)', marginRight: 'auto', overflowWrap: 'anywhere' }}>{terminal.id}</code>
                  {terminal.operating_mode === 'PDV'
                    ? <span style={{ color: 'var(--accent-success)', fontWeight: 600 }}>{m.ready}</span>
                    : (
                      <>
                        <span style={muted}>{m.notReady}</span>
                        <Button variant="secondary" onClick={() => setUp(terminal.id)} disabled={busy !== ''}>{m.setUp}</Button>
                      </>
                    )}
                </li>
              ))}
            </ul>
          )}
          {terminals?.length > 0 && <p style={muted}>{m.registerHint}</p>}
        </>
      )}
      {error && <p role="alert" style={{ color: 'var(--accent-error)', fontSize: '0.85rem' }}>{error}</p>}
    </div>
  );
  // ds-allow-hardcode:end
}
