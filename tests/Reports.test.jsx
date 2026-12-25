import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '../src/locales/index.jsx';
import { toCsv } from '../src/csv.js';
import { showsScreen } from '../src/screens.js';
import { money } from '../src/money.js';

const api = vi.hoisted(() => ({ salesReport: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: ReportsView } = await import('../src/views/reports/ReportsView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const report = {
  from: '2026-12-11', to: '2026-12-17', time_zone: 'America/Mexico_City', orders: 3, gross: 197.51,
  items: [{ name: 'Latte, large', category: 'Coffee', qty: 3, sales: 140 }, { name: 'Old tea', category: '', qty: 1, sales: 10.01 }],
  categories: [{ category: 'Coffee', qty: 3, sales: 140 }, { category: '', qty: 1, sales: 10.01 }],
  hours: Array.from({ length: 24 }, (_, hour) => ({ hour, orders: hour === 8 ? 2 : 0, qty: hour === 8 ? 4 : 0, sales: hour === 8 ? 150.01 : 0 })),
};
async function render() {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<I18nProvider><ReportsView /></I18nProvider>); });
  return view;
}
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.startsWith(text))?.control;
const change = (input, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('sales reports', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.setItem('merchantgo.lang', 'en');
    api.salesReport.mockReset().mockResolvedValue({ report });
  });

  it('shows sales by item, category and hour for the chosen dates', async () => {
    const view = await render();
    expect(api.salesReport).toHaveBeenCalledTimes(1);
    const [from, to] = api.salesReport.mock.calls[0];
    expect(from <= to).toBe(true);

    const [byItem, byCategory, byHour] = view.querySelectorAll('section');
    expect(byItem.querySelector('tbody').textContent).toContain(`Latte, largeCoffee3${money(140)}`);
    expect(byItem.querySelector('tbody').textContent).toContain('No category');
    expect(byCategory.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(byHour.querySelectorAll('tbody tr')).toHaveLength(1); // only hours with sales are listed
    expect(view.textContent).toContain('America/Mexico_City');

    await act(async () => { change(labelled(view, 'From'), '2026-12-01'); });
    expect(api.salesReport).toHaveBeenLastCalledWith('2026-12-01', to);
  });

  it('exports each table as a CSV a spreadsheet opens, with every hour of the day', async () => {
    const blobs = [];
    globalThis.URL.createObjectURL = vi.fn(blob => { blobs.push(blob); return 'blob:x'; });
    globalThis.URL.revokeObjectURL = vi.fn();
    const view = await render();
    const exports = [...view.querySelectorAll('button')].filter(b => b.textContent === 'Export CSV');
    await act(async () => { exports[0].click(); exports[2].click(); });
    const [items, hours] = await Promise.all(blobs.map(blob => blob.text()));
    expect(items).toBe('﻿Item,Category,Quantity,Sales\r\n"Latte, large",Coffee,3,140.00\r\nOld tea,No category,1,10.01');
    expect(hours.split('\r\n')).toHaveLength(25);
    expect(hours.split('\r\n')[9]).toBe('08:00,2,4,150.01');
  });

  it('asks for a start date on or before the end date instead of loading', async () => {
    const view = await render();
    await act(async () => { change(labelled(view, 'From'), '2099-01-01'); });
    expect(view.textContent).toContain('Choose a start date on or before the end date.');
    expect(api.salesReport).toHaveBeenCalledTimes(1);
  });

  it('quotes CSV fields that need it, and shows Reports to managers and up only', () => {
    expect(toCsv([['a"b', 'c\nd', 'plain']])).toBe('﻿"a""b","c\nd",plain');
    expect(showsScreen('reports', { role: 'MANAGER' })).toBe(true);
    expect(showsScreen('reports', { role: 'CASHIER' })).toBe(false);
  });

  it('keeps menu names that look like formulas as text, and numbers as numbers', () => {
    const csv = toCsv([['=HYPERLINK("https://evil.example","Latte")', '+1', '@SUM(A1)', '-x', '-3.00', '12.50']]).slice(1);
    expect(csv).toBe(`"'=HYPERLINK(""https://evil.example"",""Latte"")",'+1,'@SUM(A1),'-x,-3.00,12.50`);
  });
});
