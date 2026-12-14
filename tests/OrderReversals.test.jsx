import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  merchantGoRequest: vi.fn(),
  voidOrder: vi.fn(),
  refundOrder: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);

const { default: OrdersView } = await import('../src/views/orders/OrdersView.jsx');
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render(View) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<View />); });
  return container;
}

const button = (view, label) => [...view.querySelectorAll('button')].filter(b => b.textContent === label);

describe('voids and refunds', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '';
    Object.values(api).forEach(mock => mock.mockReset());
    api.voidOrder.mockResolvedValue({});
    api.refundOrder.mockResolvedValue({});
    api.merchantGoRequest.mockImplementation(async (path) => path === '/orders/active'
      ? { orders: [{ id: 'ord-1', items: ['Burger x1'], total: 12.5 }] }
      : {
          orders: [
            { id: 'open-sale', items: ['Soda x1'], total: 2, payment_method: 'CASH' },
            { id: 'closed-sale', items: ['Soda x1'], total: 2, payment_method: 'CASH', cashed_out_at: '2026-12-13T00:00:00Z' },
          ],
          reversals: [{ id: 'ord-9', reversal: 'VOID', reason: 'Customer left', reversed_by_name: 'Max', reversed_at: '2026-12-13T00:00:00Z', total: 4 }],
        });
  });

  it('lets a manager void an open order with a reason', async () => {
    setSession({ id: 'm', role: 'MANAGER', token: 't' });
    window.prompt = vi.fn().mockReturnValue('  Customer left ');
    const view = await render(OrdersView);
    await act(async () => { button(view, 'Void')[0].click(); });
    expect(api.voidOrder).toHaveBeenCalledWith('ord-1', 'Customer left');
  });

  it('does not void without a reason, and hides void from cashiers', async () => {
    setSession({ id: 'm', role: 'MANAGER', token: 't' });
    window.prompt = vi.fn().mockReturnValue('   ');
    let view = await render(OrdersView);
    await act(async () => { button(view, 'Void')[0].click(); });
    expect(api.voidOrder).not.toHaveBeenCalled();

    document.body.innerHTML = '';
    setSession({ id: 'c', role: 'CASHIER', token: 't' });
    view = await render(OrdersView);
    expect(button(view, 'Void')).toHaveLength(0);
  });

  it('offers refunds only before cashout and lists voids and refunds', async () => {
    setSession({ id: 'o', role: 'OWNER', token: 't' });
    window.prompt = vi.fn().mockReturnValue('Cold food');
    const view = await render(HistoryView);
    expect(button(view, 'Refund')).toHaveLength(1);
    expect(view.textContent).toContain('Customer left');
    await act(async () => { button(view, 'Refund')[0].click(); });
    expect(api.refundOrder).toHaveBeenCalledWith('open-sale', 'Cold food');
  });
});
