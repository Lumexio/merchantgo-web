import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const handlers = {};
vi.mock('socket.io-client', () => ({ io: () => ({ on: (event, fn) => { handlers[event] = fn; }, emit() {}, disconnect() {} }) }));
const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), kitchenDone: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: KDSView } = await import('../src/views/kds/KDSView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('kitchen tickets', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'k', role: 'MANAGER', plan: 'ENTERPRISE', token: 't', entitlements: { features: ['KDS'] } });
  });

  it('loads open tickets on start, saves "done" and shows edits', async () => {
    api.merchantGoRequest.mockResolvedValue({ orders: [
      { id: 'o1', table: 'T1', items: ['Steak x1'] },
      { id: 'o2', table: 'T2', items: ['Soup x1'], kitchen_done_at: '2026-12-16T12:00:00Z' },
    ] });
    api.kitchenDone.mockResolvedValue({});
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<KDSView />); });
    await act(async () => { handlers.connect(); });

    expect(api.merchantGoRequest).toHaveBeenCalledWith('/orders/active');
    expect(view.textContent).toContain('Steak x1');
    expect(view.textContent).not.toContain('Soup x1');

    await act(async () => { handlers.orderUpdated({ id: 'o1', table: 'T1', items: ['Steak x1', 'Cola x2'], edits: [{}] }); });
    expect(view.textContent).toContain('Cola x2');
    expect(view.textContent).toContain('Updated order');

    await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent === 'Done').click(); });
    expect(api.kitchenDone).toHaveBeenCalledWith('o1');
    expect(view.textContent).not.toContain('Steak x1');
  });
});
