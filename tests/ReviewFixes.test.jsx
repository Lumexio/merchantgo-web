import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ merchantGoRequest: vi.fn(), voidOrder: vi.fn(), discountOrder: vi.fn(), refundOrder: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: OrdersView } = await import('../src/views/orders/OrdersView.jsx');
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render(View) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<View />); });
  return view;
}

// WCAG relative luminance and contrast ratio, as the review measured them.
const luminance = hex => {
  const [r, g, b] = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('UI review quick fixes', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' } });
  });

  it('shows each open order\'s table and when it was opened', async () => {
    api.merchantGoRequest.mockResolvedValue({ orders: [{ id: 'order-1', table: 'T4', items: ['Tea x1'], total: 3, created_at: '2026-12-16T15:04:00Z' }] });
    const view = await render(OrdersView);
    const cells = [...view.querySelectorAll('tbody td')].map(td => td.textContent);
    expect([...view.querySelectorAll('thead th')].map(th => th.textContent)).toContain('Table');
    expect(cells).toContain('T4');
    expect(cells).toContain(new Date('2026-12-16T15:04:00Z').toLocaleTimeString());
  });

  it('lets wide tables scroll sideways instead of cutting off their buttons', async () => {
    api.merchantGoRequest.mockResolvedValue({ orders: [{ id: 'o1', items: ['Tea x1'], total: 3, payment_method: 'CASH' }], reversals: [] });
    const view = await render(HistoryView);
    const panel = view.querySelector('table').closest('.glass-panel');
    expect(panel.style.overflowX).toBe('auto');
    expect(panel.style.overflow).not.toBe('hidden');
  });

  it('puts readable text on the primary buttons in every theme', () => {
    const css = readFileSync('src/index.css', 'utf8') // vitest runs from the repo root;
    const hex = (block, name) => block.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i'))?.[1];
    const root = css.match(/\{[^}]*--primary:[^}]*\}/)[0];
    expect(css).toMatch(/\.btn-pos\s*\{[^}]*background:\s*var\(--action\);\s*color:\s*var\(--on-action\)/);
    // Each theme's main button: its own --action/--on-action, else its --primary/--on-primary, else the defaults.
    for (const [block] of css.matchAll(/\{[^}]*--primary:[^}]*\}/g)) {
      const action = hex(block, 'action') || hex(block, 'primary') || hex(root, 'primary');
      const onAction = hex(block, 'on-action') || hex(block, 'on-primary') || hex(root, 'on-primary');
      expect(contrast(onAction, action), block.slice(0, 40)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
