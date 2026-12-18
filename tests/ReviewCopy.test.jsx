import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../src/locales/index.jsx';
import { setSession } from '../src/store/auth.js';
import { planName, shownName } from '../src/screens.js';
import es from '../src/locales/es.js';

const api = vi.hoisted(() => ({ listTenantBranches: vi.fn(), logoutAppwriteSession: vi.fn(), branchSalesReport: vi.fn(), createTenantBranch: vi.fn(), updateTenantBranch: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: AppBar } = await import('../src/components/layout/AppBar.jsx');
const { default: BranchesView } = await import('../src/views/branches/BranchesView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render(element) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<MemoryRouter><I18nProvider>{element}</I18nProvider></MemoryRouter>); });
  return view;
}

describe('names and codes on screen (UI review 15 to 22)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'es');
    api.listTenantBranches.mockResolvedValue({ branches: [{ branch_id: 'b1', name: 'Main' }, { branch_id: 'b2', name: 'Centro' }] });
    api.branchSalesReport.mockResolvedValue({ branches: [], total: {} });
  });

  it('shows the business by name, the role and plan by their display names, never the tenant id', async () => {
    setSession({ id: 'o', name: 'Ana', role: 'OWNER', plan: 'ENTERPRISE', token: 't', tenant_id: 'tenant_69d3', branch_id: 'b1', settings: { business_name: 'Café Luna' }, entitlements: { limits: { branches: 25 } } });
    const view = await render(<AppBar onMenuToggle={() => {}} />);
    expect(view.textContent).toContain('Café Luna');
    expect(view.textContent).toContain('(Propietario)');
    expect(view.textContent).toContain('MerchantGo Overlord');
    expect(view.textContent).not.toContain('tenant_69d3');
    expect([...view.querySelectorAll('option')].map(option => option.textContent)).toEqual(['Sucursal principal', 'Centro']);
  });

  it('lists locations without their internal ids', async () => {
    setSession({ id: 'o', name: 'Ana', role: 'OWNER', plan: 'ENTERPRISE', token: 't', branch_id: 'b1', entitlements: { limits: { branches: 25 } } });
    const view = await render(<BranchesView />);
    expect([...view.querySelectorAll('tbody')].at(-1).textContent).toContain('Sucursal principal');
    expect(view.textContent).not.toContain('b2');
  });

  it('names plans as merchantgo.store does and keeps stored names the owner chose', () => {
    expect(['FREE', 'PRO', 'ENTERPRISE'].map(planName)).toEqual(['Free Solo Starter', 'MerchantGo Pro', 'MerchantGo Overlord']);
    expect(shownName('Express Counter', es)).toBe('Mostrador');
    expect(shownName('Terraza', es)).toBe('Terraza');
  });
});
