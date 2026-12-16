import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { getSession, setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({ saveTenantSettings: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: BusinessSettings } = await import('../src/views/settings/BusinessSettings.jsx');
const { money } = await import('../src/money.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const defaults = { business_name: '', address: '', currency: 'USD', tax_rate: 0, prices_include_tax: true, business_type: 'solo', setup_completed: false };

const change = (element, value) => {
  const proto = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};

describe('business settings', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    api.saveTenantSettings.mockReset();
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', settings: defaults });
  });

  it('saves currency, tax and business type and updates the session', async () => {
    api.saveTenantSettings.mockImplementation(async body => ({ settings: { ...defaults, ...body } }));
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<BusinessSettings />); });
    const [currency, type] = view.querySelectorAll('select');
    await act(async () => {
      change(view.querySelector('input'), 'Tacos Ana');
      change(currency, 'MXN');
      change(view.querySelector('input[type="number"]'), '16');
      change(type, 'staff');
    });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    expect(api.saveTenantSettings).toHaveBeenCalledWith({
      business_name: 'Tacos Ana', address: '', currency: 'MXN', tax_rate: 16, prices_include_tax: true, business_type: 'staff', tables: [],
    });
    expect(getSession().settings.currency).toBe('MXN');
    expect(view.querySelector('[role="status"]').textContent).toBe('Business settings saved.');
  });

  it('lets a restaurant with staff set its tables, and skips blank ones', async () => {
    api.saveTenantSettings.mockImplementation(async body => ({ settings: { ...defaults, ...body } }));
    setSession({ ...getSession(), settings: { ...defaults, business_type: 'staff', tables: [{ name: 'T1', area: 'Patio' }] } });
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<BusinessSettings />); });
    const button = text => [...view.querySelectorAll('button')].find(b => b.textContent === text);
    await act(async () => { button('Add table').click(); });
    expect(view.querySelector('input[aria-label="Area (optional) 2"]').value).toBe('Patio');
    await act(async () => { change(view.querySelector('input[aria-label="Table name 2"]'), 'T2'); });
    await act(async () => { button('Add table').click(); });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(api.saveTenantSettings.mock.calls[0][0].tables).toEqual([{ name: 'T1', area: 'Patio' }, { name: 'T2', area: 'Patio' }]);
    expect(getSession().settings.tables).toHaveLength(2);
  });

  it('shows no tables to a solo counter', async () => {
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<BusinessSettings />); });
    expect(view.textContent).not.toContain('Add table');
  });

  it('formats money in the restaurant currency', () => {
    expect(money(10)).toContain('10.00');
    expect(money(10)).toContain('$');
    setSession({ ...getSession(), settings: { ...defaults, currency: 'EUR' } });
    expect(money(10)).toContain('€');
  });
});
