import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { shownName } from '../../screens.js';
import { useI18n } from '../../locales/index.jsx';
import { getSession } from '../../store/auth.js';
import { kitchenDone, merchantGoRequest } from '../../api/merchantgo.js';
import { notify } from '../../components/ui/index.jsx';

export default function KDSView() {
  const { t, lang } = useI18n();
  const session = getSession();
  const [orders, setOrders] = useState([]);
  const [connected, setConnected] = useState(false);
  // The last new ticket, read out by screen readers; the beep alone reaches only those who can hear it.
  const [arrived, setArrived] = useState(null);
  // One sound player for the screen. Browsers keep it muted until someone clicks the page (after a reload, say),
  // and a kitchen screen is rarely clicked, so the screen says when beeps are off and offers a button.
  const audio = useRef(null);
  // Tickets whose "done" is still being saved; a void or shift close in the meantime means they must not come back.
  const pending = useRef(new Set());
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const Player = window.AudioContext || window.webkitAudioContext;
    if (!Player) return undefined;
    const player = new Player();
    audio.current = player;
    const sync = () => setMuted(player.state !== 'running');
    sync();
    player.addEventListener?.('statechange', sync);
    return () => { player.close?.(); audio.current = null; };
  }, []);
  const turnOnSound = () => audio.current?.resume().catch(() => null);
  const beep = () => {
    const player = audio.current;
    if (!player || player.state !== 'running') return;
    const tone = player.createOscillator();
    tone.connect(player.destination);
    tone.frequency.value = 880;
    tone.start();
    tone.stop(player.currentTime + 0.1);
  };

  useEffect(() => {
    if (!session?.token || !session?.entitlements?.features?.includes('KDS')) return;
    
    // Connect to WebSocket gateway
    const socket = io(import.meta.env.VITE_API_BASE_URL || 'https://api.merchantgo.store', {
      auth: { token: session.token, ...(session.selected_branch ? { branch: session.selected_branch } : {}) },
      withCredentials: true,
      path: '/socket.io',
      transports: ['websocket', 'polling']
    });

    // Open tickets the kitchen has not finished yet, so a reload or a second screen starts with them.
    const loadOpen = () => merchantGoRequest('/orders/active')
      .then(data => setOrders((data?.orders || []).filter(order => !order.kitchen_done_at).map(order => ({ ...order, kds_received_at: new Date(order.created_at || Date.now()) }))))
      .catch(() => null);

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('joinTenantRoom', {});
      loadOpen();
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('orderCreated', (payload) => {
      // A reconnect can deliver a ticket the open-orders load already brought in.
      setOrders(current => (current.some(o => o.id === payload.id) ? current : [...current, { ...payload, kds_received_at: new Date() }]));
      setArrived({ table: payload.table, count: (payload.items || []).length });
      beep();
    });

    // An edit replaces the ticket (or brings back a finished one when items were added); a void takes it off.
    socket.on('orderUpdated', (payload) => {
      if (payload.reversal) {
        pending.current.delete(payload.id);
        setOrders(current => current.filter(o => o.id !== payload.id));
        return;
      }
      setOrders(current => current.some(o => o.id === payload.id)
        ? current.map(o => (o.id === payload.id ? { ...payload, kds_received_at: o.kds_received_at } : o))
        : [...current, { ...payload, kds_received_at: new Date() }]);
    });

    socket.on('shiftClosed', () => { pending.current.clear(); setOrders([]); });

    return () => socket.disconnect();
  }, [session?.token]);

  // Saved on the server so the ticket stays done on every screen; it leaves this screen either way.
  // If the server does not save it, the ticket comes back so the kitchen does not lose it.
  const bumpOrder = (order) => {
    pending.current.add(order.id);
    setOrders(c => c.filter(o => o.id !== order.id));
    kitchenDone(order.id).then(() => pending.current.delete(order.id), error => {
      if (!pending.current.delete(order.id)) return; // voided or shift closed meanwhile: it stays off the screen
      setOrders(c => (c.some(o => o.id === order.id) ? c : [order, ...c]));
      notify(`${t.kds.bumpFailed} ${error.message}`, 'error');
    });
  };

  // Same rule as the server: only plans and roles with the kitchen display entitlement can connect.
  if (!session?.entitlements?.features?.includes('KDS')) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '60px' }}>
        <h1 style={{ fontSize: '1.8rem', marginBottom: '16px', color: 'var(--text-main)' }}>{t.kds.lockedTitle}</h1>
        <p style={{ color: 'var(--text-muted)' }}>{t.kds.lockedBody}</p>
      </div>
    );
  }

  return (
    <div style={{ padding: '0', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <p role="status" className="sr-only">{arrived && t.kds.newOrder.replace('{table}', arrived.table || t.kds.counter).replace('{count}', String(arrived.count))}</p>
      {!connected && (
        <div style={{ background: 'var(--accent-error)', color: 'var(--on-error)', padding: '16px', textAlign: 'center', fontWeight: 800, fontSize: '1.2rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', zIndex: 100, position: 'relative' }}>
          {t.kds.disconnected}
        </div>
      )}
      {muted && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', flexWrap: 'wrap', padding: '12px 16px', border: '2px solid var(--outline)', background: 'var(--glass-overlay)', color: 'var(--text-main)', fontWeight: 700 }}>
          {t.kds.soundOff}
          <button type="button" className="btn-pos" onClick={turnOnSound}>{t.kds.soundOn}</button>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', padding: '16px 24px 0 24px' }}>
        <h1 style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem' }}>{t.kds.title}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color: connected ? 'var(--accent-success)' : 'var(--accent-error)' }}>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: connected ? 'var(--accent-success)' : 'var(--accent-error)' }}></div>
          {connected ? t.kds.live : t.kds.connecting}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '16px', overflowX: 'auto', paddingBottom: '16px', flex: 1 }}>
        {orders.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', border: '2px dashed var(--border-glass)', borderRadius: 0 }}>
            <p>{t.kds.waiting}</p>
          </div>
        ) : (
          orders.map((order, idx) => (
            <div key={order.id || idx} style={{ minWidth: '280px', background: 'var(--glass-overlay)', border: '1px solid var(--border-glass)', borderRadius: 0, display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '16px', backgroundColor: 'rgba(var(--primary-rgb), 0.15)', borderBottom: '1px solid var(--border-glass)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--accent-main)' }}>{shownName(order.table, t) || t.kds.counter}</span>
                  <span style={{ fontSize: '0.8rem' }}>{order.kds_received_at?.toLocaleTimeString(lang)}</span>
                </div>
                <div style={{ fontSize: '0.9rem' }}>{t.common.server}: <span style={{ color: 'var(--text-main)' }}>{order.waiter || t.nav.staff}</span></div>
                {order.edits?.length > 0 && <div style={{ marginTop: '6px', fontSize: '0.8rem', fontWeight: 800, color: 'var(--accent-main)' }}>{t.kds.updated}</div>}
              </div>
              <div style={{ padding: '16px', flex: 1, overflowY: 'auto' }}>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(order.items || []).map((item, i) => (
                    <li key={i} style={{ fontSize: '1.1rem', fontWeight: 600, borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '8px' }}>
                      {typeof item === 'string' ? item : `${item.name} x${item.qty || 1}`}
                    </li>
                  ))}
                </ul>
              </div>
              <div style={{ padding: '16px', borderTop: '1px solid var(--border-glass)' }}>
                <button onClick={() => bumpOrder(order)} className="btn-pos" style={{ width: '100%', padding: '14px', fontSize: '1.1rem', backgroundColor: 'var(--accent-success)', color: 'var(--on-success)' }}>
                  {t.kds.bump}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
