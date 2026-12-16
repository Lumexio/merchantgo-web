import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), refundOrder: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');
const { money } = await import('../src/money.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function openReceipt(settings) {
  setSession({ id: 'o', role: 'CASHIER', plan: 'PRO', token: 't', settings: { currency: 'USD', ...settings } });
  api.merchantGoRequest.mockResolvedValue({
    orders: [{ id: 'order-abc123', items: ['Coffee x2', 'Bagel x1'], total: 11.6, tax: 1.6, tax_rate: 16, payment_method: 'CARD', settled_at: '2026-12-15T15:00:00Z' }],
    reversals: [],
  });
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<HistoryView />); });
  await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent === 'Receipt').click(); });
  return view;
}

describe('customer receipt', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
  });

  it('shows business, order number, items, tax, total and payment, and prints', async () => {
    const view = await openReceipt({ business_name: 'Café Luna', address: 'Calle 5', prices_include_tax: false });
    const receipt = view.querySelector('.receipt-print').textContent;
    for (const text of ['Café Luna', 'Calle 5', 'Order #abc123', 'Coffee x2', 'Bagel x1', `Subtotal${money(10)}`, `Tax 16%${money(1.6)}`, `Total${money(11.6)}`, 'Paid byCard']) {
      expect(receipt).toContain(text);
    }
    window.print = vi.fn();
    await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent === 'Print or save PDF').click(); });
    expect(window.print).toHaveBeenCalled();
    await act(async () => { [...view.querySelectorAll('[role="dialog"] button')].find(b => b.textContent === 'Close').click(); });
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows included tax under the total when menu prices include it', async () => {
    const view = await openReceipt({ prices_include_tax: true });
    const receipt = view.querySelector('.receipt-print').textContent;
    expect(receipt).not.toContain('Subtotal');
    expect(receipt).toContain(`Includes tax 16%${money(1.6)}`);
  });
});
