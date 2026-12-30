import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ listTenantMenuItems: vi.fn(), createTenantMenuItem: vi.fn(), updateTenantMenuItem: vi.fn(), stockConnectionStatus: vi.fn(), listStockProducts: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: MenuView } = await import('../src/views/menu/MenuView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The control a visible label names, as a person finds it.
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.trim().startsWith(text))?.control;
const change = (element, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent.trim() === text);
const input = (view, label) => view.querySelector(`input[aria-label="${label}"]`) || labelled(view, label);

async function render() {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<MenuView />); });
  return view;
}

describe('menu add-ons', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: { currency: 'USD' }, entitlements: { limits: { menuItems: 50 } } });
  });

  it('saves a required size group with priced options and drops blank rows', async () => {
    api.listTenantMenuItems.mockResolvedValue({ items: [] });
    api.createTenantMenuItem.mockResolvedValue({});
    const view = await render();
    await act(async () => { button(view, 'Add Item').click(); });
    await act(async () => {
      change(input(view, 'Item name'), 'Latte');
      change(input(view, 'Price'), '3');
    });
    await act(async () => { button(view, 'Add add-on group').click(); });
    await act(async () => {
      change(input(view, 'Group name (e.g. Size) 1'), 'Size');
      view.querySelector('fieldset input[type="checkbox"]').click();
      change(input(view, 'Option 1.1'), 'Small');
    });
    await act(async () => { button(view, 'Add option').click(); });
    await act(async () => {
      change(input(view, 'Option 1.2'), 'Large');
      change(input(view, 'Extra price 1.2'), '1');
    });
    await act(async () => { button(view, 'Add option').click(); });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    expect(api.createTenantMenuItem.mock.calls[0][0].option_groups).toEqual([
      { name: 'Size', required: true, multiple: false, options: [{ name: 'Small', price: 0 }, { name: 'Large', price: 1 }] },
    ]);
  });

  it('loads an item\'s add-ons for editing and lists their groups in the menu', async () => {
    api.listTenantMenuItems.mockResolvedValue({ items: [{ $id: 'm1', name: 'Latte', price: 3, option_groups: [{ name: 'Size', required: true, multiple: false, options: [{ name: 'Large', price: 1 }] }] }] });
    const view = await render();
    expect(view.textContent).toContain('Add-ons: Size');
    await act(async () => { button(view, 'Edit').click(); });
    expect(input(view, 'Group name (e.g. Size) 1').value).toBe('Size');
    expect(input(view, 'Extra price 1.1').value).toBe('1');
  });
});
