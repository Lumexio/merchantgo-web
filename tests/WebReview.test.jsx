import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { localDay } from '../src/dates.js';

// The kitchen's live connection: the test plays the server by calling the handlers the screen registered.
const handlers = {};
const io = vi.hoisted(() => vi.fn());
vi.mock('socket.io-client', () => ({ io }));
const api = vi.hoisted(() => ({
  merchantGoRequest: vi.fn(), refundOrder: vi.fn(), kitchenDone: vi.fn(),
  listTenantMenuItems: vi.fn(), createTenantMenuItem: vi.fn(), updateTenantMenuItem: vi.fn(),
  stockConnectionStatus: vi.fn(), listStockProducts: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);

const { default: KDSView } = await import('../src/views/kds/KDSView.jsx');
const { default: HistoryView } = await import('../src/views/history/HistoryView.jsx');
const { default: MenuView } = await import('../src/views/menu/MenuView.jsx');
const { UIHost } = await import('../src/components/ui/index.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent.trim() === text);
const change = (element, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};
async function render(View) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<><UIHost /><View /></>); });
  return view;
}
const serverSends = async (event, payload) => { await act(async () => { handlers[event](payload); }); };
const tickets = view => [...view.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Done').length;

// A browser sound player that starts muted, as Chrome does before anyone clicks the page.
class MutedPlayer {
  state = 'suspended';
  listeners = [];
  tones = 0;
  currentTime = 0;
  destination = {};
  addEventListener(_event, listener) { this.listeners.push(listener); }
  resume() { this.state = 'running'; this.listeners.forEach(listener => listener()); return Promise.resolve(); }
  close() {}
  createOscillator() { const player = this; return { frequency: {}, connect() {}, start() { player.tones += 1; }, stop() {} }; }
}

beforeEach(() => {
  document.body.innerHTML = '';
  sessionStorage.clear();
  localStorage.setItem('merchantgo.lang', 'en');
  Object.values(api).forEach(mock => mock.mockReset());
  Object.keys(handlers).forEach(key => delete handlers[key]);
  io.mockImplementation(() => ({ on: (event, handler) => { handlers[event] = handler; }, emit() {}, disconnect() {} }));
});
afterEach(() => { delete window.AudioContext; });

describe('kitchen display after review', () => {
  beforeEach(() => {
    setSession({ id: 'o', role: 'OWNER', plan: 'ENTERPRISE', token: 't', entitlements: { features: ['KDS'] } });
    api.merchantGoRequest.mockResolvedValue({ orders: [] });
  });

  it('shows a ticket once, takes a voided one off, and brings back a ticket the server did not mark done', async () => {
    const view = await render(KDSView);
    await serverSends('connect');
    await serverSends('orderCreated', { id: 'o1', table: 'Patio', items: ['Taco x1'] });
    await serverSends('orderCreated', { id: 'o1', table: 'Patio', items: ['Taco x1'] });
    expect(tickets(view)).toBe(1);

    await serverSends('orderUpdated', { id: 'o1', table: 'Patio', items: ['Taco x1'], reversal: 'VOID' });
    expect(tickets(view)).toBe(0);

    api.kitchenDone.mockRejectedValue(new Error('Network down.'));
    await serverSends('orderCreated', { id: 'o2', table: 'Bar', items: ['Agua x1'] });
    await act(async () => { button(view, 'Done').click(); });
    expect(tickets(view)).toBe(1);
    expect(document.body.textContent).toContain('The ticket could not be marked done, so it is back on the screen. Network down.');
  });

  it('keeps a ticket voided while its "done" was being saved off the screen when that save fails', async () => {
    let failDone;
    api.kitchenDone.mockImplementation(() => new Promise((_resolve, reject) => { failDone = reject; }));
    const view = await render(KDSView);
    await serverSends('connect');
    await serverSends('orderCreated', { id: 'o4', table: 'Patio', items: ['Taco x1'] });
    await act(async () => { button(view, 'Done').click(); });
    await serverSends('orderUpdated', { id: 'o4', table: 'Patio', items: ['Taco x1'], reversal: 'VOID' });
    await act(async () => { failDone(new Error('Network down.')); });
    expect(tickets(view)).toBe(0);
  });

  it('says when the browser mutes the beep and turns it on with one click', async () => {
    let player;
    window.AudioContext = class extends MutedPlayer { constructor() { super(); player = this; } };
    const view = await render(KDSView);
    expect(view.textContent).toContain('Sound is off');

    await act(async () => { button(view, 'Turn on sound').click(); });
    expect(view.textContent).not.toContain('Sound is off');
    await serverSends('orderCreated', { id: 'o3', table: 'Patio', items: ['Taco x1'] });
    expect(player.tones).toBe(1);
  });
});

describe('order history after review', () => {
  beforeEach(() => setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' } }));

  it('asks for today where the restaurant is and says a card refund needs the money returned', async () => {
    api.merchantGoRequest.mockResolvedValue({
      orders: [
        { id: 'card-1', table: 'Patio', total: 10, payment_method: 'CARD', settled_at: new Date().toISOString(), items: [] },
        { id: 'cash-1', table: 'Bar', total: 5, payment_method: 'CASH', settled_at: new Date().toISOString(), items: [] },
      ],
      reversals: [],
    });
    const view = await render(HistoryView);
    const zone = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(api.merchantGoRequest).toHaveBeenCalledWith(`/orders/history?from=${localDay()}&tz=${zone}`);

    const refunds = [...view.querySelectorAll('button')].filter(b => b.textContent === 'Refund');
    await act(async () => { refunds[0].click(); });
    expect(view.querySelector('[role="dialog"]').textContent).toContain('return the card payment to the customer');
    await act(async () => { button(view.querySelector('[role="dialog"]'), 'Cancel').click(); });

    await act(async () => { refunds[1].click(); });
    expect(view.querySelector('[role="dialog"]').textContent).not.toContain('card payment');
    await act(async () => { button(view.querySelector('[role="dialog"]'), 'Cancel').click(); });
  });
});

describe('menu prices after review', () => {
  it('saves a free item without making the owner type its 0 price again', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' }, entitlements: { limits: { menuItems: 50 } } });
    api.listTenantMenuItems.mockResolvedValue({ items: [{ $id: 'w1', name: 'Water', category: 'Drinks', price: 0 }] });
    api.updateTenantMenuItem.mockResolvedValue({});
    const view = await render(MenuView);
    await act(async () => { [...view.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.includes('Water') || b.textContent.trim() === 'Edit').click(); });
    const price = [...view.querySelectorAll('label')].find(l => l.textContent.trim().startsWith('Price')).control;
    expect(price.value).toBe('0');
    await act(async () => { price.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(api.updateTenantMenuItem.mock.calls[0][1].price).toBe(0);
  });

  it('refuses a negative price instead of saving the item', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' }, entitlements: { limits: { menuItems: 50 } } });
    api.listTenantMenuItems.mockResolvedValue({ items: [] });
    const view = await render(MenuView);
    await act(async () => { button(view, 'Add Item').click(); });
    const field = label => [...view.querySelectorAll('label')].find(l => l.textContent.trim().startsWith(label)).control;
    await act(async () => { change(field('Item name'), 'Taco'); change(field('Price'), '-45'); });
    await act(async () => { field('Price').form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    expect(view.textContent).toContain('Enter a price from 0 to 10000.');
    expect(api.createTenantMenuItem).not.toHaveBeenCalled();
  });
});

describe('errors and colours after review', () => {
  it('announces errors to screen readers on every screen that shows one', () => {
    for (const file of ['auth/LoginView', 'auth/RegisterView', 'staff/StaffView', 'menu/MenuView', 'history/HistoryView', 'orders/OrdersView', 'dashboard/DashboardView']) {
      expect(readFileSync(`src/views/${file}.jsx`, 'utf8'), file).toMatch(/role="alert"/);
    }
  });

  it('takes every colour from the theme (the receipt stays black on white paper on purpose)', () => {
    const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
    const fixed = [...files('src/views'), ...files('src/components')]
      .filter(file => file.endsWith('.jsx') && !file.endsWith('Receipt.jsx'))
      .filter(file => /#[0-9a-f]{3,8}\b/i.test(readFileSync(file, 'utf8')));
    expect(fixed).toEqual([]);
  });
});
