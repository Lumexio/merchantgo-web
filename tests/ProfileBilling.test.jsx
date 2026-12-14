import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const api = vi.hoisted(() => ({
  listTenantMenuItems: vi.fn(),
  listTenantStaff: vi.fn(),
  listTenantBranches: vi.fn(),
  createCheckoutSession: vi.fn(),
  createPortalSession: vi.fn(),
  refreshPlan: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);

const { default: ProfileView } = await import('../src/views/profile/ProfileView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<ProfileView />); });
  return container;
}

const buttons = (view, text) => [...view.querySelectorAll('button')].filter(b => b.textContent.includes(text));
const session = (role, plan) => ({ id: 'u', role, plan, token: 't', entitlements: { limits: {} } });

describe('profile billing', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '';
    Object.values(api).forEach(mock => mock.mockReset());
    [api.listTenantMenuItems, api.listTenantStaff, api.listTenantBranches].forEach(mock => mock.mockResolvedValue([]));
    api.refreshPlan.mockResolvedValue(null);
    api.createPortalSession.mockResolvedValue({});
  });

  it('lets a free owner start checkout and shows checkout errors inline', async () => {
    setSession(session('OWNER', 'FREE'));
    api.createCheckoutSession.mockRejectedValue(new Error('Price ID for PRO (team) is not configured'));
    const view = await render();
    expect(buttons(view, 'Upgrade')).toHaveLength(4);
    expect(buttons(view, 'Manage subscription')).toHaveLength(0);
    await act(async () => { buttons(view, 'Upgrade Team')[0].click(); });
    expect(api.createCheckoutSession).toHaveBeenCalledWith('PRO', 'team');
    expect(view.querySelector('[role="alert"]').textContent).toContain('not configured');
  });

  it('switches to the portal once Stripe reports a paid plan', async () => {
    setSession(session('OWNER', 'FREE'));
    api.refreshPlan.mockResolvedValue(session('OWNER', 'PRO'));
    const view = await render();
    expect(buttons(view, 'Upgrade')).toHaveLength(0);
    await act(async () => { buttons(view, 'Manage subscription')[0].click(); });
    expect(api.createPortalSession).toHaveBeenCalled();
  });

  it('keeps billing to the owner', async () => {
    setSession(session('ADMIN', 'PRO'));
    const view = await render();
    expect(buttons(view, 'Upgrade')).toHaveLength(0);
    expect(buttons(view, 'Manage subscription')).toHaveLength(0);
    expect(view.textContent).toContain('Only the account owner can change the plan.');
  });
});
