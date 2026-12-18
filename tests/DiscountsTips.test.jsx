import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), voidOrder: vi.fn(), refundOrder: vi.fn(), discountOrder: vi.fn(), listTenantReports: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: OrdersView } = await import('../src/views/orders/OrdersView.jsx');
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');
const { default: ZReportsView } = await import('../src/views/zreports/ZReportsView.jsx');
const { UIHost } = await import('../src/components/ui/index.jsx');
const { money } = await import('../src/money.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render(View) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<><UIHost /><View /></>); });
  return view;
}
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent === text);
const change = (element, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('discounts and tips', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'm', role: 'MANAGER', plan: 'PRO', token: 't', settings: { currency: 'USD' } });
  });

  it('lets a manager discount an open order by percent with a reason', async () => {
    api.merchantGoRequest.mockResolvedValue({ orders: [{ id: 'order-abc123', items: ['Coffee x2'], total: 23.2 }] });
    api.discountOrder.mockResolvedValue({});
    const view = await render(OrdersView);
    await act(async () => { button(view, 'Discount').click(); });
    const dialog = view.querySelector('[role="dialog"]');
    expect(button(view, 'Apply discount').disabled).toBe(true);
    await act(async () => {
      change(dialog.querySelector('input[type="number"]'), '10');
      change(dialog.querySelector('input[maxlength="200"]'), 'Regular customer');
    });
    await act(async () => { button(view, 'Apply discount').click(); });
    expect(api.discountOrder).toHaveBeenCalledWith('order-abc123', { type: 'PERCENT', value: 10, reason: 'Regular customer' });
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows the discount and tip of each sale, the day\'s tips, and both on the receipt', async () => {
    api.merchantGoRequest.mockResolvedValue({
      orders: [{ id: 'order-abc123', items: ['Coffee x2'], total: 20.88, tip: 3, payment_method: 'CARD', discount: { amount: 2.32, reason: 'Regular customer', by_name: 'Max' }, edits: [{ by_name: 'Sam', before: ['Coffee x1'], after: ['Coffee x2'] }] }],
      reversals: [],
    });
    const view = await render(HistoryView);
    expect(view.querySelector('[data-testid="history-summary"]').textContent).toContain(`Tips: ${money(3)}`);
    const row = view.querySelector('tbody tr').textContent;
    expect(row).toContain(`Discount -${money(2.32)} (Regular customer, Max)`);
    expect(row).toContain('Edited by Sam (1)');
    expect(row).toContain(money(3));

    await act(async () => { button(view, 'Receipt').click(); });
    const receipt = view.querySelector('.receipt-print').textContent;
    expect(receipt).toContain(`Discount (Regular customer)-${money(2.32)}`);
    expect(receipt).toContain(`Tip${money(3)}`);
    expect(receipt).toContain(`Total paid${money(23.88)}`);
  });

  it('shows discounts and tips on a new Z-report and in the report list', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' } });
    const report = { type: 'GENERAL', status: 'SHIFT_CLOSED_SUCCESS', gross_revenue: 32.48, discounts: { count: 1, total: 2.32 }, tips: { total: 4.5, cash: 1.5, card: 3 }, payment_breakdown: { cash: 11.6, card: 20.88 } };
    api.listTenantReports.mockResolvedValue({ reports: [{ $id: 'r1', ...report }] });
    api.merchantGoRequest.mockResolvedValue({ z_report_ticket: report });
    const view = await render(ZReportsView);
    const row = view.querySelector('tbody tr').textContent;
    expect(row).toContain(money(2.32));
    expect(row).toContain(money(4.5));
    await act(async () => { view.querySelector('button.btn-pos').click(); });
    await act(async () => { view.querySelector('[role="dialog"] button[type="submit"]').click(); }); // confirm the Z-report
    expect(view.textContent).toContain(`Discounts: 1 (${money(2.32)})`);
    expect(view.textContent).toContain(`Tips: ${money(4.5)} (Cash ${money(1.5)}, Card ${money(3)})`);
  });
});
