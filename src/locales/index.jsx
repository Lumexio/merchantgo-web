import { createContext, useContext, useState } from 'react';
import en from './en.js';
import es from './es.js';
import fr from './fr.js';
import ja from './ja.js';
import ru from './ru.js';

export const LOCALES = { en, es, fr, ja, ru };
// Each language is named in itself so people can find their own.
export const LANGUAGES = [['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['ja', '日本語'], ['ru', 'Русский']];
const LANG_KEY = 'merchantgo.lang';

function initialLang() {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved && LOCALES[saved]) return saved;
  const browser = (navigator.language || 'en').slice(0, 2);
  return LOCALES[browser] ? browser : 'en';
}

export const I18nContext = createContext({ t: en, lang: 'en', setLang: () => {} });

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  const setLang = (l) => { localStorage.setItem(LANG_KEY, l); setLangState(l); };
  return <I18nContext.Provider value={{ t: LOCALES[lang] || en, lang, setLang }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
