import { getSession } from './store/auth.js';

/** Formats an amount in the restaurant's currency (from its settings) and the browser's number style. */
export function money(amount, currency = getSession()?.settings?.currency || 'USD') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(amount) || 0);
}

// Currencies of the markets MerchantGo is sold in first; pickers also list the saved one.
export const COMMON_CURRENCIES = ['MXN', 'USD', 'EUR', 'COP', 'ARS', 'CLP', 'PEN', 'BRL', 'GTQ', 'CAD', 'GBP', 'JPY', 'RUB'];
