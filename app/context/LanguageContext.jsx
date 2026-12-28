'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { LANGUAGES, LANG_KEY } from '../i18n/languages';
import { fileUrl } from '../data/documents';
import { mediaKind, SHARED } from '../data/site-content';

// Loaded only inside the admin, so visitors never download it.
const EditBridge = dynamic(() => import('../components/EditBridge'), { ssr: false });

// Each dictionary loads only when its language is selected.
const LOADERS = {
  es: () => import('../i18n/locales/es.json'),
  ar: () => import('../i18n/locales/ar.json'),
  kk: () => import('../i18n/locales/kk.json'),
  hi: () => import('../i18n/locales/hi.json'),
  id: () => import('../i18n/locales/id.json'),
  th: () => import('../i18n/locales/th.json'),
};

const isRtlLang = (code) => Boolean(LANGUAGES.find((l) => l.code === code)?.rtl);

const interpolate = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? vars[key] : match)) : text;

const LanguageContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (text, vars) => interpolate(text, vars),
  tx: (value) => value,
  link: (name, fallback) => fallback,
  documents: {},
  isRtl: false,
});
const SiteContext = createContext(null);

// The admin opens the site's pages in a frame with this name to edit them (see EditBridge.jsx).
export const EDIT_FRAME = 'remevia-admin';
export const inEditor = () => typeof window !== 'undefined' && window.name === EDIT_FRAME && window.parent !== window;

const neverChanges = () => () => {};

// While editing: every text on the page, so a click can be matched to it. scope → original → details.
export const editRegistry = new Map();
function register(scope, source, base, raw, shown) {
  if (!editRegistry.has(scope)) editRegistry.set(scope, new Map());
  editRegistry.get(scope).set(source, { base, raw, shown });
}
// Values in the product data that are not wording.
const NOT_TEXT = new Set(['slug', 'cls', 'packagingType', 'related', 'rates', 'video', 'href']);

// Builds the translate functions for one part of the site. An edit made in /admin wins over the
// built-in translation; a language without either shows the English edit, then the original.
function translator({ lang, dict, content, editing, scope }) {
  const edits = content[scope];
  const find = (source) => {
    const base = dict?.[source] ?? source;
    const edit = edits?.[lang]?.[source] ?? (dict?.[source] === undefined ? edits?.en?.[source] : undefined);
    if (edit === undefined) return [base, base];
    return [base, mediaKind(source) === 'text' ? edit : fileUrl(edit)];
  };
  const t = (source, vars) => {
    if (typeof source !== 'string') return source;
    const [base, raw] = find(source);
    const shown = interpolate(raw, vars);
    if (editing) register(scope, source, base, raw, shown);
    return shown;
  };
  // Translates every string in a data object. Product names, paths and other
  // values with no dictionary entry pass through unchanged.
  const tx = function walk(value, key) {
    if (typeof value === 'string') return NOT_TEXT.has(key) ? value : t(value);
    if (Array.isArray(value)) return value.map((item) => walk(item, key));
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    }
    return value;
  };
  return { t, tx: (value) => tx(value) };
}

/**
 * Renders a translated string containing <b>…</b> or <a>…</a> markup, so a
 * translation can move the emphasised words or link to fit its grammar.
 */
export function rich(text, linkProps = {}) {
  return text.split(/(<(?:b|a)>.*?<\/(?:b|a)>)/g).map((part, idx) => {
    const match = part.match(/^<(b|a)>(.*)<\/\1>$/);
    if (!match) return part;
    return match[1] === 'b'
      ? <b key={idx}>{match[2]}</b>
      : <a key={idx} {...linkProps}>{match[2]}</a>;
  });
}

// `site` is what was saved in /admin: { content, documents }.
export function LanguageProvider({ children, site }) {
  const [draft, setDraft] = useState(null); // unsaved content, shown only inside the admin
  const editing = useSyncExternalStore(neverChanges, inEditor, () => false);
  const [state, setState] = useState({ lang: 'en', dict: null });
  const requestId = useRef(0);
  const dictRef = useRef(null);
  const englishTitle = useRef(null);
  const appliedTitle = useRef(null);

  const applyLang = useCallback(async (code) => {
    const id = ++requestId.current;
    let dict = null;
    try {
      if (LOADERS[code]) dict = (await LOADERS[code]()).default;
      // A newer selection was made while this dictionary was loading.
      if (id !== requestId.current) return;
      setState({ lang: code, dict });
    } catch (e) {
      // The dictionary failed to load, so stay on the current language.
    } finally {
      if (id === requestId.current) {
        document.documentElement.removeAttribute('data-i18n-pending');
      }
    }
  }, []);

  useEffect(() => {
    if (inEditor()) { // the admin chooses the language there
      document.documentElement.removeAttribute('data-i18n-pending');
      return;
    }
    let saved = null;
    try {
      saved = localStorage.getItem(LANG_KEY);
    } catch (e) {
      // localStorage unavailable
    }
    if (saved && LOADERS[saved]) applyLang(saved);
    else document.documentElement.removeAttribute('data-i18n-pending');
  }, [applyLang]);

  const setLang = useCallback((code) => {
    if (inEditor()) return;
    try {
      localStorage.setItem(LANG_KEY, code);
    } catch (e) {
      // localStorage unavailable
    }
    applyLang(code);
  }, [applyLang]);

  useEffect(() => {
    document.documentElement.lang = state.lang;
    document.documentElement.dir = isRtlLang(state.lang) ? 'rtl' : 'ltr';
  }, [state.lang]);

  // Next.js sets each page's English <title> on navigation; translate it in place.
  useEffect(() => {
    dictRef.current = state.dict;
    const syncTitle = () => {
      const current = document.title;
      // Any title we did not set ourselves is a new English one from Next.js.
      if (current !== appliedTitle.current) englishTitle.current = current;
      const wanted = dictRef.current?.[englishTitle.current] ?? englishTitle.current;
      appliedTitle.current = wanted;
      if (wanted !== current) document.title = wanted;
    };
    syncTitle();
    const observer = new MutationObserver(syncTitle);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [state.dict]);

  const content = useMemo(() => draft || site?.content || {}, [draft, site]);
  const documents = site?.documents;
  const base = useMemo(() => {
    const shared = translator({ ...state, content, editing, scope: SHARED });
    return {
      lang: state.lang,
      setLang,
      isRtl: isRtlLang(state.lang),
      documents: documents || {},
      // Addresses set in the admin under "Header & footer" (social pages, WhatsApp number).
      link: (name, fallback) => content[SHARED]?.en?.[`link:${name}`] ?? fallback,
      ...shared,
    };
  }, [state, content, documents, editing, setLang]);
  const siteValue = useMemo(() => ({ state, content, editing, base }), [state, content, editing, base]);

  return (
    <SiteContext.Provider value={siteValue}>
      <LanguageContext.Provider value={base}>
        {children}
        {editing && <EditBridge lang={state.lang} content={content} setDraft={setDraft} applyLang={applyLang} />}
      </LanguageContext.Provider>
    </SiteContext.Provider>
  );
}

// Wraps the page itself, so its edits belong to that page only and not to the header and footer.
export function PageScope({ children }) {
  const { state, content, editing, base } = useContext(SiteContext);
  const pathname = usePathname() || '/';
  const value = useMemo(
    () => ({ ...base, ...translator({ ...state, content, editing, scope: pathname }) }),
    [state, content, editing, base, pathname],
  );
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
