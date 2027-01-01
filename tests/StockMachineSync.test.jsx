import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '../src/locales/index.jsx';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  stockConnectionStatus: vi.fn(), connectStockMachine: vi.fn(), disconnectStockMachine: vi.fn(), listStockProducts: vi.fn(),
  listTenantMenuItems: vi.fn(), createTenantMenuItem: vi.fn(), updateTenantMenuItem: vi.fn(), listTenantBranches: vi.fn(), copyMenuFrom: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: StockMachineSync } = await import('../src/views/settings/StockMachineSync.jsx');
const { default: MenuView } = await import('../src/views/menu/MenuView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const change = (element, value) => {
  const proto = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};
async function render(node) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<I18nProvider>{node}</I18nProvider>); });
  return view;
}
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent.trim() === text);

describe('StockMachine sync', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(fn => fn.mockReset());
    api.listTenantMenuItems.mockResolvedValue({ items: [{ $id: 'm1', name: 'Burger', category: 'Food', price: 100, active: true, stock_components: [{ product_id: 10, quantity: 1 }] }] });
    api.listTenantBranches.mockResolvedValue({ branches: [] });
    api.listStockProducts.mockResolvedValue({ products: [{ id: 10, name: 'Bun', location: 'Main' }, { id: 11, name: 'Beef kg', location: 'Main' }] });
  });

  it('connects with the key StockMachine showed', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValueOnce({ connected: false, pending: 0, last_error: null })
      .mockResolvedValueOnce({ connected: true, connected_at: '2026-12-30T10:00:00.000Z', pending: 0, last_error: null });
    api.connectStockMachine.mockResolvedValue({ connected: true });
    const view = await render(<StockMachineSync />);

    await act(async () => { change(view.querySelector('input'), '  smk_abc123  '); });
    await act(async () => { button(view, 'Connect StockMachine').click(); });

    expect(api.connectStockMachine).toHaveBeenCalledWith('smk_abc123');
    expect(view.querySelector('[data-test="stock-connected"]')).not.toBeNull();
    expect(view.querySelector('[data-test="stock-signup"]')).toBeNull();
  });

  it('links to StockMachine sign-up until connected', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: false, pending: 0, last_error: null });
    const view = await render(<StockMachineSync />);
    expect(view.querySelector('[data-test="stock-signup"] a').getAttribute('href')).toBe('https://app.stockmachine.online/register');
  });

  it('shows sales waiting and the last failure', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true, connected_at: '2026-12-30T10:00:00.000Z', pending: 2, last_error: 'StockMachine answered 401' });
    const view = await render(<StockMachineSync />);
    expect(view.textContent).toContain('2 sales are waiting to reach StockMachine.');
    expect(view.textContent).toContain('Last attempt failed: StockMachine answered 401');
  });

  it('lets an owner set what a menu item uses from stock, and saves it', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true });
    api.updateTenantMenuItem.mockResolvedValue({});
    const view = await render(<MenuView />);
    expect(view.querySelector('[data-test="stock-uses"]').textContent).toContain('Bun × 1');

    await act(async () => { button(view, 'Edit').click(); });
    await act(async () => { button(view, 'Add stock product').click(); });
    const selects = view.querySelectorAll('select[aria-label^="Stock product"]');
    await act(async () => {
      change(selects[1], '11');
      change(view.querySelector('input[aria-label="Amount 2"]'), '0.15');
    });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    expect(api.updateTenantMenuItem).toHaveBeenCalledWith('m1', expect.objectContaining({
      stock_components: [{ product_id: 10, quantity: 1 }, { product_id: 11, quantity: 0.15 }],
    }));
  });

  it('flags sold-out items, shows what the stock still covers, and links to StockMachine', async () => {
    setSession({ id: 'm', role: 'MANAGER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true });
    api.listTenantMenuItems.mockResolvedValue({ items: [
      { $id: 'm1', name: 'Burger', category: 'Food', price: 100, active: true, stock_components: [{ product_id: 10, quantity: 1 }], stock_servings: 0 },
      { $id: 'm2', name: 'Fries', category: 'Food', price: 40, active: true, stock_components: [{ product_id: 11, quantity: 0.2 }], stock_servings: 7 },
      { $id: 'm3', name: 'Old special', category: 'Food', price: 90, active: false, stock_components: [{ product_id: 10, quantity: 1 }], stock_servings: 0 },
      { $id: 'm4', name: 'Water', category: 'Drinks', price: 20, active: true, stock_servings: null },
    ] });
    const view = await render(<MenuView />);
    expect(view.querySelectorAll('[data-test="sold-out"]')).toHaveLength(1); // the inactive item stays "Inactive"
    expect(view.querySelector('[data-test="servings-left"]').textContent).toBe('7 left');
    const banner = view.querySelector('[data-test="sold-out-banner"]');
    expect(banner.textContent).toContain('too little stock for one more: 1');
    expect(banner.querySelector('a').getAttribute('href')).toBe('https://app.stockmachine.online');
  });

  it('shows owners what a serving costs and its margin, from StockMachine cost prices', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true });
    api.listStockProducts.mockResolvedValue({ products: [{ id: 10, name: 'Bun', location: 'Main', costPrice: 5 }, { id: 11, name: 'Beef kg', location: 'Main', costPrice: 0 }] });
    api.listTenantMenuItems.mockResolvedValue({ items: [
      { $id: 'm1', name: 'Burger', category: 'Food', price: 100, active: true, stock_components: [{ product_id: 10, quantity: 2 }] },
      { $id: 'm2', name: 'Steak', category: 'Food', price: 200, active: true, stock_components: [{ product_id: 10, quantity: 1 }, { product_id: 11, quantity: 0.3 }] },
    ] });
    const view = await render(<MenuView />);
    const costs = [...view.querySelectorAll('[data-test="stock-cost"]')].map(line => line.textContent);
    expect(costs[0]).toMatch(/^Cost .*10.* · margin 90%$/);
    expect(costs[1]).toBe('Cost not set: add cost prices in StockMachine to see the margin'); // beef has no cost there
  });

  it('keeps costs from managers', async () => {
    setSession({ id: 'm', role: 'MANAGER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true });
    api.listStockProducts.mockResolvedValue({ products: [{ id: 10, name: 'Bun', location: 'Main', costPrice: 5 }] });
    const view = await render(<MenuView />);
    expect(view.querySelector('[data-test="stock-uses"]')).not.toBeNull();
    expect(view.querySelector('[data-test="stock-cost"]')).toBeNull();
  });

  it('shows no sold-out banner when StockMachine tracks nothing', async () => {
    setSession({ id: 'm', role: 'MANAGER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: false });
    const view = await render(<MenuView />);
    expect(view.querySelector('[data-test="sold-out-banner"]')).toBeNull();
    expect(view.querySelector('[data-test="servings-left"]')).toBeNull();
  });

  it('shows managers what an item uses, but leaves its recipe alone when they save', async () => {
    setSession({ id: 'm', role: 'MANAGER', plan: 'PRO', token: 't' });
    api.stockConnectionStatus.mockResolvedValue({ connected: true });
    api.updateTenantMenuItem.mockResolvedValue({});
    const view = await render(<MenuView />);
    expect(view.querySelector('[data-test="stock-uses"]')).not.toBeNull();

    await act(async () => { button(view, 'Edit').click(); });
    expect(button(view, 'Add stock product')).toBeUndefined();
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(api.updateTenantMenuItem.mock.calls[0][1]).not.toHaveProperty('stock_components');
  });
});
