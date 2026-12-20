import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  mercadoPagoStatus: vi.fn(), connectMercadoPago: vi.fn(), disconnectMercadoPago: vi.fn(),
  listCardTerminals: vi.fn(), enableTerminalPosMode: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: CardTerminals } = await import('../src/views/settings/CardTerminals.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render() {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<CardTerminals />); });
  return view;
}
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent === text);

describe('card terminals in Settings', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'o', role: 'OWNER', plan: 'FREE', token: 't' });
  });

  it('lets the owner connect Mercado Pago', async () => {
    api.mercadoPagoStatus.mockResolvedValue({ configured: true, connected: false });
    const view = await render();
    await act(async () => { button(view, 'Connect Mercado Pago').click(); });
    expect(api.connectMercadoPago).toHaveBeenCalled();
  });

  it('tells an admin the owner connects, and says when the server has no Mercado Pago app', async () => {
    setSession({ id: 'a', role: 'ADMIN', plan: 'PRO', token: 't' });
    api.mercadoPagoStatus.mockResolvedValue({ configured: true, connected: false });
    let view = await render();
    expect(button(view, 'Connect Mercado Pago')).toBeUndefined();
    expect(view.textContent).toContain("The owner connects the restaurant's Mercado Pago account.");

    document.body.innerHTML = '';
    api.mercadoPagoStatus.mockResolvedValue({ configured: false, connected: false });
    view = await render();
    expect(view.textContent).toContain('Card terminals are not available on this server yet.');
  });

  it('lists terminals and sets one up for MerchantGo', async () => {
    api.mercadoPagoStatus.mockResolvedValue({ configured: true, connected: true, connectedAt: '2026-12-19T10:00:00Z' });
    api.listCardTerminals.mockResolvedValue({ terminals: [{ id: 'NEWLAND_N950__A1', operating_mode: 'STANDALONE' }, { id: 'NEWLAND_N950__B2', operating_mode: 'PDV' }] });
    api.enableTerminalPosMode.mockResolvedValue({});
    const view = await render();
    await act(async () => { button(view, 'Show terminals').click(); });
    const rows = view.querySelectorAll('li');
    expect(rows).toHaveLength(2);
    expect(rows[1].textContent).toContain('Ready for MerchantGo');
    await act(async () => { button(view, 'Use with MerchantGo').click(); });
    expect(api.enableTerminalPosMode).toHaveBeenCalledWith('NEWLAND_N950__A1');
    expect(view.querySelectorAll('li')[0].textContent).toContain('Ready for MerchantGo');
    expect(view.textContent).toContain('pick this terminal on each desktop or Android register');
  });

  it('clears the return flag from Mercado Pago from the address', async () => {
    window.history.replaceState(null, '', '/settings?mercadoPago=connected');
    api.mercadoPagoStatus.mockResolvedValue({ configured: true, connected: true, connectedAt: '2026-12-19T10:00:00Z' });
    await render();
    expect(window.location.search).toBe('');
  });
});
