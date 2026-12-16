import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { getSession, setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ saveTenantSettings: vi.fn(), createTenantMenuItem: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: SetupWizard } = await import('../src/components/SetupWizard.jsx');
const { showsScreen } = await import('../src/screens.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const defaults = { business_name: '', address: '', currency: 'USD', tax_rate: 0, prices_include_tax: true, business_type: 'solo', setup_completed: false };

const change = (element, value) => {
  const proto = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};

async function render(props = {}) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<SetupWizard {...props} />); });
  return view;
}

const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent === text);

describe('first-run setup', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    api.saveTenantSettings.mockReset().mockImplementation(async body => ({ settings: { ...defaults, ...body } }));
    api.createTenantMenuItem.mockReset().mockResolvedValue({ item: {} });
    setSession({ id: 'o', role: 'OWNER', plan: 'FREE', token: 't', settings: defaults });
  });

  it('opens for an owner who has not finished setup, but not for staff or after setup', async () => {
    expect((await render()).querySelector('[role="dialog"]')).not.toBeNull();
    document.body.innerHTML = '';
    setSession({ ...getSession(), role: 'SERVER' });
    expect((await render()).querySelector('[role="dialog"]')).toBeNull();
    setSession({ ...getSession(), role: 'OWNER', settings: { ...defaults, setup_completed: true } });
    expect((await render()).querySelector('[role="dialog"]')).toBeNull();
  });

  it('saves the business type, currency and tax, adds the first items, and closes', async () => {
    const view = await render();
    await act(async () => {
      view.querySelector('input[value="staff"]').click();
      change(view.querySelector('select'), 'MXN');
      change(view.querySelector('input[type="number"]'), '16');
      change(view.querySelector('input[aria-label="Item name 1"]'), 'Latte');
      change(view.querySelector('input[aria-label="Price 1"]'), '3.5');
    });
    await act(async () => { button(view, 'Finish setup').click(); });

    expect(api.createTenantMenuItem).toHaveBeenCalledTimes(1);
    expect(api.createTenantMenuItem).toHaveBeenCalledWith({ name: 'Latte', category: 'Menu', price: 3.5 });
    expect(api.saveTenantSettings).toHaveBeenCalledWith({ business_type: 'staff', currency: 'MXN', tax_rate: 16, setup_completed: true });
    expect(getSession().settings).toMatchObject({ business_type: 'staff', currency: 'MXN', setup_completed: true });
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });

  it('skipping only marks setup as done', async () => {
    const view = await render();
    await act(async () => { button(view, 'Skip for now').click(); });
    expect(api.createTenantMenuItem).not.toHaveBeenCalled();
    expect(api.saveTenantSettings).toHaveBeenCalledWith({ setup_completed: true });
    expect(view.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps the wizard open with the error and does not re-add saved items on retry', async () => {
    api.createTenantMenuItem.mockResolvedValueOnce({ item: {} }).mockRejectedValueOnce(new Error('Menu item limit reached'));
    const view = await render();
    await act(async () => {
      change(view.querySelector('input[aria-label="Item name 1"]'), 'Latte');
      change(view.querySelector('input[aria-label="Price 1"]'), '3.5');
      change(view.querySelector('input[aria-label="Item name 2"]'), 'Mocha');
      change(view.querySelector('input[aria-label="Price 2"]'), '4');
    });
    await act(async () => { button(view, 'Finish setup').click(); });
    expect(view.querySelector('[role="alert"]').textContent).toContain('Menu item limit reached');
    expect(view.querySelector('input[aria-label="Item name 1"]').value).toBe('Mocha');
    expect(api.saveTenantSettings).not.toHaveBeenCalled();
  });
});

describe('screens a business sees', () => {
  const session = (business_type, accountType) => ({ settings: { business_type }, entitlements: { accountType } });

  it('hides staff, kitchen and branches for a solo counter', () => {
    expect(['staff', 'kds', 'branches', 'menu'].map(key => showsScreen(key, session('solo')))).toEqual([false, false, false, true]);
  });

  it('shows staff and kitchen for a place with staff, and branches only for several locations', () => {
    expect(['staff', 'kds', 'branches'].map(key => showsScreen(key, session('staff')))).toEqual([true, true, false]);
    expect(showsScreen('branches', session('multi'))).toBe(true);
  });

  it('shows staff to a Team plan even when the type says solo, and everything to older sessions', () => {
    expect(showsScreen('staff', session('solo', 'team'))).toBe(true);
    expect(showsScreen('branches', {})).toBe(true);
  });
});
