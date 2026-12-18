import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), refundOrder: vi.fn(), listTenantReports: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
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

describe('tax in history and Z-reports', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' } });
  });

  it('shows each sale\'s tax and the day\'s sales, tax and net sales', async () => {
    api.merchantGoRequest.mockResolvedValue({
      orders: [
        { id: 'tax-1', items: ['Coffee x1'], total: 11.6, tax: 1.6, payment_method: 'CASH' },
        { id: 'old-1', items: ['Tea x1'], total: 5, payment_method: 'CARD' },
      ],
      reversals: [],
    });
    const view = await render(HistoryView);
    const summary = view.querySelector('[data-testid="history-summary"]').textContent;
    expect(summary).toContain(money(16.6));
    expect(summary).toContain(`Tax: ${money(1.6)}`);
    expect(summary).toContain(`Net sales: ${money(15)}`);
    const rows = [...view.querySelectorAll('tbody tr')].map(row => row.textContent);
    expect(rows[0]).toContain(money(1.6));
    expect(rows[1]).toContain('\u2014');
  });

  it('shows tax and net sales on a new Z-report and in the report list', async () => {
    api.listTenantReports.mockResolvedValue({ reports: [
      { $id: 'r1', type: 'GENERAL', total_orders_closed: 2, gross_revenue: 21.6, tax_collected: 2.98, net_sales: 18.62, payment_breakdown: { cash: 11.6, card: 10 } },
      { $id: 'r0', generated_at: '2026-12-01T22:00:00Z', type: 'GENERAL', total_orders_closed: 1, gross_revenue: 5, payment_breakdown: { cash: 5, card: 0 } },
    ] });
    api.merchantGoRequest.mockResolvedValue({ z_report_ticket: { type: 'GENERAL', status: 'SHIFT_CLOSED_SUCCESS', gross_revenue: 21.6, tax_collected: 2.98, net_sales: 18.62, payment_breakdown: { cash: 11.6, card: 10 } } });
    const view = await render(ZReportsView);

    const rows = [...view.querySelectorAll('tbody tr')].map(row => row.textContent);
    expect(rows[0]).toContain(money(2.98));
    expect(rows[0]).toContain(money(18.62));
    expect(rows[1].match(/\u2014/g)).toHaveLength(4); // tax, net sales, discounts, tips

    await act(async () => { view.querySelector('button.btn-pos').click(); });
    await act(async () => { view.querySelector('[role="dialog"] button[type="submit"]').click(); }); // confirm the Z-report
    expect(view.textContent).toContain(`Tax: ${money(2.98)}`);
    expect(view.textContent).toContain(`Net sales: ${money(18.62)}`);
  });
});
