import { describe, it, expect, beforeEach, vi } from 'vitest';
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../src/locales/index.jsx';
import { setSession } from '../src/store/auth.js';

const handlers = vi.hoisted(() => ({}));
vi.mock('socket.io-client', () => ({ io: () => ({ on: (name, fn) => { handlers[name] = fn; }, emit() {}, disconnect() {} }) }));
vi.mock('../src/api/merchantgo.js', async (actual) => ({ ...(await actual()), merchantGoRequest: vi.fn().mockResolvedValue({ orders: [] }), kitchenDone: vi.fn() }));
const { default: App } = await import('../src/App.jsx');
const { default: KDSView } = await import('../src/views/kds/KDSView.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function render(element) {
  const view = document.createElement('div');
  document.body.appendChild(view);
  await act(async () => { createRoot(view).render(element); });
  return view;
}

// WCAG relative luminance and contrast ratio.
const luminance = hex => {
  const [r, g, b] = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('accessibility (coherence step 17)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    sessionStorage.clear();
    localStorage.setItem('merchantgo.lang', 'en');
  });

  it('keeps brand, success, error and card colours readable as text in the light themes', () => {
    const css = readFileSync('src/index.css', 'utf8');
    for (const theme of ['light-default', 'light-warm']) {
      const block = css.match(new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`))[1];
      const token = name => block.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i'))[1];
      for (const name of ['primary', 'accent-success', 'accent-error', 'accent-card', 'text-muted']) {
        expect(contrast(token(name), 'ffffff'), `${theme} ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(token('on-success'), token('accent-success')), `${theme} on-success`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('puts readable text on error fills (the kitchen disconnected banner) in every theme', () => {
    const css = readFileSync('src/index.css', 'utf8');
    for (const theme of ['dark-default', 'light-default', 'dark-ocean', 'light-warm']) {
      const block = css.match(new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`))[1];
      const token = name => block.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, 'i'))[1];
      expect(contrast(token('on-error'), token('accent-error')), `${theme} on-error`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('names the screen and language for the browser and screen readers, with labelled sign-in fields', async () => {
    localStorage.setItem('merchantgo.lang', 'es');
    const view = await render(<MemoryRouter initialEntries={['/login']}><I18nProvider><App /></I18nProvider></MemoryRouter>);
    expect(document.title).toBe('Iniciar sesión · MerchantGo');
    expect(document.documentElement.lang).toBe('es');
    expect(view.querySelectorAll('h1')).toHaveLength(1);
    const email = view.querySelector('input[type="email"]');
    expect(email.labels[0].textContent).toBe('Correo electrónico');
    expect(email.autocomplete).toBe('email');
    expect(view.querySelector('input[type="password"]').autocomplete).toBe('current-password');
  });

  it('announces a new kitchen ticket, not only with a beep', async () => {
    setSession({ id: 'o', role: 'OWNER', plan: 'ENTERPRISE', token: 't', entitlements: { features: ['KDS'] } });
    const view = await render(<KDSView />);
    expect(view.querySelector('[role="status"]').textContent).toBe('');
    await act(async () => { handlers.orderCreated({ id: 'o1', table: 'T4', items: ['Latte x1', 'Croissant x2'] }); });
    expect(view.querySelector('[role="status"]').textContent).toBe('New order: T4, 2 items');
  });
});
