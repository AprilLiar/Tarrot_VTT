import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { socket } from './socket.js';
import { LANGS, LANG_NAMES, parseTable, translate, makeTr, renderParts } from '../../shared/localization.js';
// The Russian texts: the Markdown table people fix by hand on GitHub, bundled at build time into a file of its own that is fetched only
// when the language is Russian (0.2.48: an English page never downloads it).
let TABLE = null;
const EMPTY = new Map();
const loadTable = () => import('../../LOCALIZATION.md?raw').then((m) => (TABLE = parseTable(m.default).map));
const STORAGE_KEY = 'tarrot.lang';

// The language is a setting of this device (browser storage), like the remembered identity.
function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch {}
  return navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

const LangContext = createContext({ lang: 'en', setLang: () => {}, t: (text) => text, parts: (m) => renderParts(m) });

// Everything the interface says goes through t("English text", { params }); see LOCALIZATION.md.
export const useT = () => useContext(LangContext).t;
export const useLang = () => useContext(LangContext);
// A message from the server as coloured pieces: [{ text, c? }] (see renderParts in shared/localization.js).
export const useParts = () => useContext(LangContext).parts;
export { LANGS, LANG_NAMES };

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(initialLang);
  const [, setLoaded] = useState(!!TABLE);
  const table = lang === 'ru' ? TABLE : EMPTY;
  useEffect(() => {
    if (lang === 'ru' && !TABLE) loadTable().then(() => setLoaded(true));
  }, [lang]);
  const t = useMemo(() => (text, params) => translate(lang, table ?? EMPTY, text, params), [lang, table]);

  const setLang = useCallback((next) => {
    if (!LANGS.includes(next)) return;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    // Switching to Russian: the table first, then the language (the page stays as it is meanwhile, nothing is unmounted).
    if (next === 'ru' && !TABLE) loadTable().then(() => setLangState(next));
    else setLangState(next);
  }, []);

  // The GM pushed a language to everybody.
  useEffect(() => {
    const onForced = ({ key, value }) => key === 'lang' && setLang(value);
    socket.on('setting:forced', onForced);
    return () => socket.off('setting:forced', onForced);
  }, [setLang]);

  // The server writes its own messages (errors, combat lines) in this socket's language.
  useEffect(() => {
    document.documentElement.lang = lang;
    const tell = () => socket.emit('lang:set', { lang });
    if (socket.connected) tell();
    socket.on('connect', tell);
    return () => socket.off('connect', tell);
  }, [lang]);

  const parts = useMemo(() => {
    const tr = makeTr(lang, table ?? EMPTY);
    return (message) => renderParts(message, tr);
  }, [lang, table]);
  const value = useMemo(() => ({ lang, setLang, t, parts }), [lang, setLang, t, parts]);
  // Opened in Russian: the page waits the moment the table takes to arrive, so it never flashes in English first.
  if (!table) return null;
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}
