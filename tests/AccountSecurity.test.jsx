import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../src/locales/index.jsx';
import { getSession, setSession } from '../src/store/auth.js';
import { UIHost } from '../src/components/ui/index.jsx';

const api = vi.hoisted(() => ({
  verifyEmail: vi.fn(), resendVerification: vi.fn(), changePassword: vi.fn(),
  listTenantMenuItems: vi.fn(), listTenantStaff: vi.fn(), listTenantBranches: vi.fn(),
  createCheckoutSession: vi.fn(), createPortalSession: vi.fn(), refreshPlan: vi.fn(),
}));
vi.mock('../src/api/merchantgo.js', () => api);
const { default: ProfileView } = await import('../src/views/profile/ProfileView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const owner = { id: 'o', name: 'Ana', email: 'ana@example.com', role: 'OWNER', plan: 'FREE', token: 't', email_verified: false, entitlements: { limits: {} } };
async function render() {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(<MemoryRouter><I18nProvider><ProfileView /><UIHost /></I18nProvider></MemoryRouter>); });
  return view;
}
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.startsWith(text))?.control;
const button = (view, text) => [...view.querySelectorAll('button')].find(b => b.textContent === text);
const type = (input, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('account security', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    api.listTenantMenuItems.mockResolvedValue({ items: [] });
    api.listTenantStaff.mockResolvedValue({ staff: [] });
    api.listTenantBranches.mockResolvedValue({ branches: [] });
    api.refreshPlan.mockResolvedValue(null);
    setSession(owner);
  });

  it('confirms the email with the emailed code', async () => {
    api.verifyEmail.mockRejectedValueOnce(new Error('Invalid or expired confirmation code')).mockResolvedValueOnce({ email_verified: true });
    const view = await render();
    expect(view.textContent).toContain('We sent a confirmation code to ana@example.com');
    await act(async () => { type(labelled(view, 'Confirmation code'), 'abcd2345'); });
    await act(async () => { button(view, 'Confirm email').click(); });
    expect(view.textContent).toContain('Invalid or expired confirmation code');
    await act(async () => { button(view, 'Confirm email').click(); });
    expect(api.verifyEmail).toHaveBeenLastCalledWith('ABCD2345');
    expect(getSession().email_verified).toBe(true);
    expect(view.textContent).not.toContain('Confirm your email');
  });

  it('treats an email confirmed in another browser as confirmed instead of sending a code', async () => {
    api.resendVerification.mockResolvedValue({ email_verified: true });
    const view = await render();
    await act(async () => { button(view, 'Send a new code').click(); });
    expect(getSession().email_verified).toBe(true);
  });

  it('changes the password only when both new passwords match, and shows a wrong current password', async () => {
    api.changePassword.mockRejectedValueOnce(new Error('Current password is incorrect')).mockResolvedValueOnce({});
    const view = await render();
    const fill = async (current, next, repeat) => act(async () => {
      type(labelled(view, 'Current password'), current);
      type(labelled(view, 'New password'), next);
      type(labelled(view, 'Repeat the new password'), repeat);
    });
    const submit = () => act(async () => { view.querySelectorAll('form')[1].dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await fill('old-pass1', 'new-pass1', 'new-pass2');
    await submit();
    expect(view.textContent).toContain('The new passwords do not match.');
    expect(api.changePassword).not.toHaveBeenCalled();
    await fill('wrong-pass', 'new-pass1', 'new-pass1');
    await submit();
    expect(view.textContent).toContain('Current password is incorrect');
    await submit();
    expect(api.changePassword).toHaveBeenLastCalledWith('wrong-pass', 'new-pass1');
    expect(labelled(view, 'Current password').value).toBe('');
    expect(document.body.textContent).toContain('Password changed.');
  });

  it('explains that an upgrade needs a confirmed email', async () => {
    api.createCheckoutSession.mockRejectedValue(new Error('EMAIL_NOT_VERIFIED'));
    const view = await render();
    await act(async () => { [...view.querySelectorAll('button')].find(b => b.textContent.startsWith('Upgrade')).click(); });
    expect(view.querySelector('[role="alert"]').textContent).toContain('Confirm your email before upgrading');
  });
});
