import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setSession } from '../src/store/auth.js';

const io = vi.hoisted(() => vi.fn(() => ({ on() {}, emit() {}, disconnect() {} })));
vi.mock('socket.io-client', () => ({ io }));
const { default: KDSView } = await import('../src/views/kds/KDSView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<KDSView />); });
  return container;
}

describe('kitchen display gate', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    io.mockClear();
  });

  it('shows the upgrade notice to Pro and never connects', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'PRO', token: 't', entitlements: { features: ['CREATE_ORDER'] } });
    const view = await render();
    expect(view.textContent).toContain('part of Overlord');
    expect(io).not.toHaveBeenCalled();
  });

  it('connects for plans that include the kitchen display', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'ENTERPRISE', token: 't', entitlements: { features: ['KDS'] } });
    const view = await render();
    expect(view.textContent).toContain('Kitchen Display');
    expect(io).toHaveBeenCalledTimes(1);
  });
});
