import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn(), resetPassword: vi.fn() }));
vi.mock('../src/api/merchantgo.js', () => api);
const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async (importOriginal) => ({ ...(await importOriginal()), useNavigate: () => navigate }));

const { default: ForgotPasswordView } = await import('../src/views/auth/ForgotPasswordView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The control a visible label names, as a person finds it.
const labelled = (view, text) => [...view.querySelectorAll('label')].find(label => label.textContent.trim().startsWith(text))?.control;

const type = (input, value) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const submit = async (view) => {
  await act(async () => { view.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
};

describe('forgot password', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.setItem('merchantgo.lang', 'en');
    Object.values(api).forEach(mock => mock.mockReset());
    navigate.mockReset();
  });

  async function render() {
    const view = document.createElement('div');
    document.body.appendChild(view);
    await act(async () => { createRoot(view).render(<MemoryRouter><ForgotPasswordView /></MemoryRouter>); });
    return view;
  }

  it('sends a code, then sets the new password and signs in', async () => {
    api.requestPasswordReset.mockResolvedValue({});
    api.resetPassword.mockResolvedValue({});
    const view = await render();
    await act(async () => { type(view.querySelector('input[type="email"]'), 'owner@example.com'); });
    await submit(view);
    expect(api.requestPasswordReset).toHaveBeenCalledWith('owner@example.com');

    await act(async () => {
      type(labelled(view, 'Reset code'), 'abcd2345');
      type(view.querySelector('input[type="password"]'), 'new-password');
    });
    await submit(view);
    expect(api.resetPassword).toHaveBeenCalledWith('owner@example.com', 'ABCD2345', 'new-password');
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('shows the server error when the code is wrong', async () => {
    api.requestPasswordReset.mockResolvedValue({});
    api.resetPassword.mockRejectedValue(new Error('Invalid or expired reset code'));
    const view = await render();
    await act(async () => { type(view.querySelector('input[type="email"]'), 'owner@example.com'); });
    await submit(view);
    await act(async () => {
      type(labelled(view, 'Reset code'), 'WRONG123');
      type(view.querySelector('input[type="password"]'), 'new-password');
    });
    await submit(view);
    expect(view.querySelector('[role="alert"]').textContent).toBe('Invalid or expired reset code');
    expect(navigate).not.toHaveBeenCalled();
  });
});
