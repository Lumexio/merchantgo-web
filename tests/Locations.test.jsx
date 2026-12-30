import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { getSession, setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  listTenantBranches: vi.fn(), logoutSession: vi.fn(), copyMenuFrom: vi.fn(), branchSalesReport: vi.fn(),
  listTenantMenuItems: vi.fn(), createTenantMenuItem: vi.fn(), updateTenantMenuItem: vi.fn(),
  listTenantStaff: vi.fn(), createTenantStaff: vi.fn(), updateTenantStaff: vi.fn(), getStationCode: vi.fn(),
  createTenantBranch: vi.fn(), updateTenantBranch: vi.fn(), stockConnectionStatus: vi.fn(), listStockProducts: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: AppBar } = await import('../src/components/layout/AppBar.jsx');
const { default: MenuView } = await import('../src/views/menu/MenuView.jsx');
const { default: StaffView } = await import('../src/views/staff/StaffView.jsx');
const { default: BranchesView } = await import('../src/views/branches/BranchesView.jsx');
const { money } = await import('../src/money.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The control a visible label names, as a person finds it.
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.trim().startsWith(text))?.control;
const branches = [{ branch_id: 'branch_root', name: 'Downtown' }, { branch_id: 'b2', name: 'Uptown' }];
const owner = (plan = 'ENTERPRISE', role = 'OWNER') => ({
  id: 'o', name: 'Ana', role, plan, token: 't', branch_id: 'branch_root', settings: { currency: 'USD' },
  entitlements: { features: ['SHARED_STAFF_PIN'], limits: { branches: plan === 'ENTERPRISE' ? 25 : 1, menuItems: 250, staff: 100 } },
});
async function render(element) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<MemoryRouter>{element}</MemoryRouter>); });
  return view;
}
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent.trim() === text);
const change = (element, value) => {
  const proto = element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
  element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};

describe('several locations', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    api.listTenantBranches.mockResolvedValue({ branches });
  });

  it('lets an Overlord owner switch location, which every request then carries', async () => {
    setSession(owner());
    window.location.reload = vi.fn();
    const view = await render(<AppBar onMenuToggle={() => {}} />);
    const picker = [...view.querySelectorAll('label')].find(label => label.textContent.startsWith('Location')).querySelector('select');
    expect([...picker.options].map(option => option.textContent)).toEqual(['Downtown', 'Uptown']);
    await act(async () => { change(picker, 'b2'); });
    expect(getSession().selected_branch).toBe('b2');
    expect(window.location.reload).toHaveBeenCalled();
  });

  it('sends the chosen location with each request, and nothing when none is chosen', async () => {
    const { merchantGoRequest } = await vi.importActual('../src/api/merchantgo.js');
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    setSession({ ...owner(), selected_branch: 'b2' });
    await merchantGoRequest('/orders/active');
    expect(globalThis.fetch.mock.calls[0][1].headers['X-MerchantGo-Branch']).toBe('b2');
    setSession(owner());
    await merchantGoRequest('/orders/active');
    expect(globalThis.fetch.mock.calls[1][1].headers['X-MerchantGo-Branch']).toBeUndefined();
  });

  it('shows no location switcher on a one-location plan or to a manager', async () => {
    setSession(owner('PRO'));
    expect((await render(<AppBar onMenuToggle={() => {}} />)).textContent).not.toContain('Location');
    document.body.innerHTML = '';
    setSession(owner('ENTERPRISE', 'MANAGER'));
    expect((await render(<AppBar onMenuToggle={() => {}} />)).textContent).not.toContain('Location');
  });

  it('copies another location\'s menu into this one', async () => {
    setSession({ ...owner(), selected_branch: 'b2' });
    api.listTenantMenuItems.mockResolvedValue({ items: [] });
    api.copyMenuFrom.mockResolvedValue({ copied: 3, skipped: 1 });
    const view = await render(<MenuView />);
    await act(async () => { button(view, 'Copy menu').click(); });
    expect(api.copyMenuFrom).toHaveBeenCalledWith('branch_root');
    expect(view.querySelector('[role="status"]').textContent).toBe('Copied: 3 · Skipped: 1');
  });

  it('assigns a new staff member to a location', async () => {
    setSession(owner());
    api.listTenantStaff.mockResolvedValue({ staff: [], limit: 100, account_type: 'team' });
    api.getStationCode.mockResolvedValue({ code: 'ABC123' });
    api.createTenantStaff.mockResolvedValue({});
    const view = await render(<StaffView />);
    await act(async () => { button(view, 'Add Staff').click(); });
    await act(async () => {
      change(labelled(view, 'Full name'), 'Lu');
      change(labelled(view, 'Location'), 'b2');
    });
    await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(api.createTenantStaff.mock.calls[0][0]).toMatchObject({ name: 'Lu', branchId: 'b2' });
  });

  it('shows sales per location and the total', async () => {
    setSession(owner());
    api.branchSalesReport.mockResolvedValue({
      from: '2026-12-16',
      branches: [{ id: 'branch_root', name: 'Downtown', orders: 1, gross: 6, cash: 6, card: 0, tax: 0, tips: 0 }, { id: 'b2', name: 'Uptown', orders: 1, gross: 4, cash: 0, card: 4, tax: 0, tips: 1 }],
      total: { orders: 2, gross: 10, cash: 6, card: 4, tax: 0, tips: 1 },
    });
    const view = await render(<BranchesView />);
    const rows = [...view.querySelectorAll('section tbody tr')].map(row => row.textContent);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toContain('All locations');
    expect(rows[2]).toContain(money(10));
  });
});
