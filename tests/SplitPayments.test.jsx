import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), refundOrder: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');
const { money } = await import('../src/money.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('split payments in history', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' } });
  });

  it('shows each part of a split sale in the list and on the receipt', async () => {
    api.merchantGoRequest.mockResolvedValue({
      orders: [{ id: 'order-abc123', items: ['Coffee x2'], total: 23.2, tip: 2, payment_method: 'CARD', payments: [{ method: 'CASH', amount: 10 }, { method: 'CARD', amount: 13.2, tip: 2 }] }],
      reversals: [],
    });
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<HistoryView />); });
    expect(view.querySelector('tbody tr').textContent).toContain(`Cash ${money(10)} + Card ${money(13.2)}`);

    await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent === 'Receipt').click(); });
    const receipt = view.querySelector('.receipt-print').textContent;
    expect(receipt).toContain(`Paid by Cash${money(10)}`);
    expect(receipt).toContain(`Paid by Card${money(15.2)}`);
  });
});
