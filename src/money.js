import { getSession } from './store/auth.js';

/** Formats an amount in the restaurant's currency (from its settings) and the browser's number style. */
export function money(amount, currency = getSession()?.settings?.currency || 'USD') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount) || 0);
}
