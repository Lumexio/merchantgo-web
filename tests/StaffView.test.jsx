import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  listTenantStaff: vi.fn(),
  createTenantStaff: vi.fn(),
  updateTenantStaff: vi.fn(),
  getStationCode: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);

const { default: StaffView } = await import('../src/views/staff/StaffView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The control a visible label names, as a person finds it.
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.trim().startsWith(text))?.control;

function session(role) {
  return {
    id: 'u-1', name: 'User', role, plan: 'PRO', token: 'token', tenant_id: 'tenant_u-1',
    entitlements: { features: ['SHARED_STAFF_PIN'], limits: { staff: 5 } },
  };
}

async function render() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<MemoryRouter><StaffView /></MemoryRouter>); });
  return container;
}

describe('StaffView', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '';
    Object.values(api).forEach(mock => mock.mockReset());
    api.getStationCode.mockResolvedValue({ code: 'ABCD2345' });
    api.listTenantStaff.mockResolvedValue({
      staff: [
        { id: 'owner', name: 'Olga', role: 'OWNER', active: true },
        { id: 'admin', name: 'Ada', role: 'ADMIN', active: true, has_pin: true },
        { id: 'server', name: 'Sam', role: 'SERVER', active: true, has_pin: false },
      ],
      limit: 5,
    });
    api.createTenantStaff.mockResolvedValue({ member: {} });
  });

  it('lets the owner add staff with a PIN and shows the station code', async () => {
    setSession(session('OWNER'));
    const view = await render();

    expect(view.querySelector('[data-testid="station-code"]').textContent).toBe('ABCD2345');
    expect(view.textContent).toContain('Not set');
    expect(view.querySelectorAll('tbody button')).toHaveLength(2); // admin and server, not the owner

    await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent.includes('Add Staff')).click(); });
    const options = [...view.querySelectorAll('select option')].map(option => option.value);
    expect(options).toEqual(['ADMIN', 'MANAGER', 'CASHIER', 'SERVER']);

    const name = labelled(view, 'Full name');
    const pin = view.querySelector('input[inputmode="numeric"]');
    const change = (input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => { change(name, 'Cam'); change(pin, '12a34'); });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });

    expect(api.createTenantStaff).toHaveBeenCalledWith({ name: 'Cam', role: 'SERVER', active: true, pin: '1234' });
  });

  it('limits a manager to roles below their own', async () => {
    setSession(session('MANAGER'));
    const view = await render();

    expect(view.querySelectorAll('tbody button')).toHaveLength(1); // only the server
    await act(async () => { view.querySelector('tbody button').click(); });
    const options = [...view.querySelectorAll('select option')].map(option => option.value);
    expect(options).toEqual(['CASHIER', 'SERVER']);
  });

  it('tells a Solo owner that staff need a Team plan', async () => {
    setSession(session('OWNER'));
    api.listTenantStaff.mockResolvedValue({ staff: [{ id: 'owner', name: 'Olga', role: 'OWNER', active: true }], limit: 1, account_type: 'solo' });
    const view = await render();
    expect(view.textContent).toContain('Solo plans are just you');
    expect(view.querySelector('a[href="/profile"]')).not.toBeNull();
    expect([...view.querySelectorAll('button')].some(b => b.textContent.includes('Add Staff'))).toBe(false);
  });

  it('hides editing from cashiers', async () => {
    setSession(session('CASHIER'));
    const view = await render();
    expect(view.querySelectorAll('tbody button')).toHaveLength(0);
    expect(api.getStationCode).not.toHaveBeenCalled();
  });
});
