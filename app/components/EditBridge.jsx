'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { editRegistry } from '../context/LanguageContext';
import { mediaKind, PRODUCT_NAMES, SHARED } from '../data/site-content';

// Runs only when a page is open inside the admin's frame. It tells the admin what was clicked, and
// shows the admin's unsaved edits on the page. Messages are accepted from this website only.

const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
const send = (message) => window.parent.postMessage({ remevia: true, ...message }, window.location.origin);

const editable = (source) => !source.startsWith('link:') && !PRODUCT_NAMES.includes(source)
  && (mediaKind(source) !== 'text' || (/\p{L}|\d/u.test(source) && !/^[/#]/.test(source)));

// Finds which original text or file is shown at a point of the page.
function itemAt(x, y) {
  const stack = document.elementsFromPoint(x, y);
  const top = stack[0];
  if (!top) return null;
  const scopeOf = (el) => (el.closest('main') ? window.location.pathname : SHARED);
  const search = (el, test) => {
    const scope = scopeOf(el);
    const found = [...(editRegistry.get(scope) || [])].filter(([source, item]) => editable(source) && test(source, item));
    return found.length ? { scope, el, found } : null;
  };

  // 1. The words under the pointer.
  const caret = document.caretPositionFromPoint?.(x, y);
  const node = caret?.offsetNode || document.caretRangeFromPoint?.(x, y)?.startContainer;
  if (node?.nodeType === 3 && top.contains(node)) {
    const el = node.parentElement;
    const range = document.createRange();
    range.selectNodeContents(node);
    const inside = [...range.getClientRects()].some((r) => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 4 && y <= r.bottom + 4);
    const words = clean(node.textContent);
    if (inside && words) {
      const whole = clean(el.textContent);
      const texts = (source) => mediaKind(source) === 'text';
      const plain = (shown) => clean(shown.replace(/<\/?[ab]>/g, ''));
      const hit = search(el, (s, i) => texts(s) && plain(i.shown) === words)
        || search(el, (s, i) => texts(s) && plain(i.shown) === whole)
        // Part of a longer text, for example the words around a bold phrase.
        || search(el, (s, i) => texts(s) && words.length > 2 && plain(i.shown).includes(words))
        || search(el, (s, i) => texts(s) && clean(i.shown).length > 3 && whole.includes(plain(i.shown)));
      if (hit) {
        const [source] = hit.found.sort((a, b) => Math.abs(a[1].shown.length - words.length) - Math.abs(b[1].shown.length - words.length))[0];
        return { scope: hit.scope, source, el };
      }
    }
  }

  // 2. A picture or video, also when something transparent lies over it.
  for (const el of stack) {
    if (el.matches('img, video')) {
      const hit = search(el, (s, i) => mediaKind(s) !== 'text' && i.shown === el.getAttribute('src'));
      if (hit) return { scope: hit.scope, source: hit.found[0][0], el };
    }
    const card = el.closest('[data-media]');
    if (card) return { scope: scopeOf(card), source: card.dataset.media, el: card };
  }
  return null;
}

export default function EditBridge({ lang, content, setDraft, applyLang }) {
  const pathname = usePathname();
  const picking = useRef(true);

  // The admin's side: unsaved edits, language, and whether clicks edit or behave normally.
  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || !e.data?.remevia) return;
      if (e.data.type === 'draft') setDraft(e.data.content);
      if (e.data.type === 'lang') applyLang(e.data.lang);
      if (e.data.type === 'picking') picking.current = e.data.on;
    };
    window.addEventListener('message', onMessage);
    send({ type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, [setDraft, applyLang]);

  // Tell the admin which texts and files this page has, after each change.
  useEffect(() => {
    const timer = setTimeout(() => {
      const items = [pathname, SHARED].flatMap((scope) => [...(editRegistry.get(scope) || [])]
        .filter(([source]) => editable(source))
        .map(([source, item]) => ({ scope, source, base: item.base, raw: item.raw })));
      send({ type: 'page', path: pathname, lang, items });
    }, 120);
    return () => clearTimeout(timer);
  }, [pathname, lang, content]);

  useEffect(() => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #1A97A4;border-radius:6px;background:rgba(26,151,164,.10);display:none';
    document.body.appendChild(box);
    // Some pictures ignore the mouse on the website; here they can be clicked.
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = 'main img, main video, footer img, header img { pointer-events: auto !important }';
    const hide = () => { box.style.display = 'none'; };
    const onMove = (e) => {
      const item = picking.current && itemAt(e.clientX, e.clientY);
      if (!item) { hide(); return; }
      const r = item.el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` });
    };
    const onClick = (e) => {
      if (!picking.current) {
        // Links to other websites and files would leave the editor.
        const a = e.target.closest?.('a[href]');
        if (a && new URL(a.href, window.location.href).origin !== window.location.origin) e.preventDefault();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const item = itemAt(e.clientX, e.clientY);
      if (item) send({ type: 'pick', scope: item.scope, source: item.source });
    };
    const block = (e) => { if (picking.current) { e.preventDefault(); e.stopPropagation(); } };
    const onSubmit = (e) => { e.preventDefault(); e.stopPropagation(); }; // no real enquiries from the editor
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('mouseleave', hide);
    document.addEventListener('click', onClick, true);
    document.addEventListener('mousedown', block, true);
    window.addEventListener('submit', onSubmit, true);
    return () => {
      box.remove();
      style.remove();
      document.removeEventListener('mousemove', onMove, true);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('mouseleave', hide);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('mousedown', block, true);
      window.removeEventListener('submit', onSubmit, true);
    };
  }, []);

  return null;
}
