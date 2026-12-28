'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ADMIN_PAGES, applyChanges, LINKS, mediaKind, SHARED } from '../data/site-content';
import { fileUrl } from '../data/documents';
import { LANGUAGES } from '../i18n/languages';
import { EDIT_FRAME } from '../context/LanguageContext';
import { post, smallerImage, uploadFile } from './api';
import Documents from './Documents';
import css from './admin.module.css';

const LINK_FIELDS = {
  linkedin: ['LinkedIn page', 'https://www.linkedin.com/company/…'],
  youtube: ['YouTube channel', 'https://www.youtube.com/@…'],
  instagram: ['Instagram page', 'https://www.instagram.com/…'],
  facebook: ['Facebook page', 'https://www.facebook.com/…'],
  whatsapp: ['WhatsApp number', 'Country code and number, digits only: 917994764845'],
};
const DESKTOP = 1280;
const keyOf = (c) => JSON.stringify([c.scope, c.lang, c.source]);
const shorten = (text, max = 90) => (text.length > max ? `${text.slice(0, max)}…` : text);

function Card({ title, children }) {
  return (
    <main className={css.gate}>
      <div className={css.card}>
        <img src="/assets/img/logo.png" alt="Remevia" width="130" height="94" />
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function AdminSetup() {
  return (
    <Card title="Admin is not connected yet">
      <p>To save changes, the website needs its Firebase key. Add these in Vercel → Project → Settings → Environment Variables, then redeploy:</p>
      <ul>
        <li><code>FIREBASE_CLIENT_EMAIL</code></li>
        <li><code>FIREBASE_PRIVATE_KEY</code></li>
      </ul>
      <p>Both are in the file from Firebase console → Project settings → Service accounts → Generate new private key.</p>
    </Card>
  );
}

export function AdminLogin() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await post('login', { id: form.get('id'), password: form.get('password') });
      router.refresh();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <Card title="Website admin">
      <form onSubmit={submit}>
        <label>Email or ID<input name="id" autoComplete="username" required autoFocus /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className={css.bad}>{error}</p>}
        <button type="submit" className={css.primary} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </Card>
  );
}

function Settings({ user, onChanged }) {
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const el = e.currentTarget;
    const form = new FormData(el);
    if (form.get('password') !== form.get('again')) { setMessage({ bad: true, text: 'The two new passwords are not the same.' }); return; }
    setBusy(true);
    setMessage(null);
    try {
      await post('account', { current: form.get('current'), email: form.get('email'), password: form.get('password') });
      el.reset();
      setMessage({ text: 'Saved. Use the new email and password from now on.' });
      onChanged();
    } catch (err) {
      setMessage({ bad: true, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={css.settings}>
      <h1>Settings</h1>
      {user.first && (
        <p className={css.warn}>
          {user.mustChange
            ? 'You are using the first login (1 and 1), which anyone could guess. Choose your own email and password to start editing.'
            : 'You are using the first login (1 and 1). Choose your own email and password below.'}
        </p>
      )}
      <form onSubmit={submit}>
        <h2>Login email and password</h2>
        <p className={css.help}>Current login: <b>{user.id}</b></p>
        <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
        <label>New email<input name="email" type="email" autoComplete="username" defaultValue={user.first ? '' : user.id} required /></label>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /><small>At least 8 characters</small></label>
        <label>New password again<input name="again" type="password" autoComplete="new-password" minLength={8} required /></label>
        {message && <p role="status" className={message.bad ? css.bad : css.good}>{message.text}</p>}
        <button type="submit" className={css.primary} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </section>
  );
}

/** Edits one text, picture or video. */
function ItemEditor({ item, lang, value, changed, onChange, onBack }) {
  const kind = mediaKind(item.source);
  const file = useRef(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const languageName = LANGUAGES.find((l) => l.code === lang).label;

  const upload = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setError('');
    setBusy('Uploading…');
    try {
      const ready = kind === 'image' ? await smallerImage(picked) : picked;
      const up = await uploadFile(ready, kind, { onProgress: (p) => setBusy(`Uploading ${p}%`) });
      onChange(up.file);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  };

  const blanks = [...new Set(item.base.match(/\{\w+\}/g) || [])];
  const missing = kind === 'text' ? blanks.filter((b) => !value.includes(b)) : [];
  const cardName = item.source.startsWith('video:') ? item.source.slice(6) : null;
  const shownVideo = value !== item.source ? fileUrl(value) : cardName ? fileUrl(`assets/video/${cardName}.mp4`) : item.source;

  return (
    <div className={css.item}>
      <button type="button" className={css.quiet} onClick={onBack}>← All texts on this page</button>
      <p className={css.where}>{item.scope === SHARED ? 'Shared: changes on every page' : 'On this page only'}</p>
      {kind === 'text' && (
        <>
          <label>
            Text ({languageName})
            <textarea autoFocus value={value} rows={Math.min(14, Math.max(3, Math.ceil(value.length / 36)))} maxLength={6000} dir="auto" onChange={(e) => onChange(e.target.value)} />
          </label>
          {!value.trim() && <p className={css.bad}>Write something here. An empty text cannot be published.</p>}
          {blanks.length > 0 && <p className={missing.length ? css.bad : css.help}>Keep {blanks.join(' and ')} in the text. The website fills it in.</p>}
          {/<[ab]>/.test(item.base) && <p className={css.help}>{'<b>…</b> makes words bold and <a>…</a> makes them a link.'}</p>}
          {lang === 'en' && <p className={css.help}>Other languages keep their own wording. Choose a language at the top to change it there.</p>}
        </>
      )}
      {kind === 'image' && <img className={css.preview} src={value === item.source ? item.source : fileUrl(value)} alt="Current picture" />}
      {kind === 'video' && <video key={shownVideo} className={css.preview} src={shownVideo} controls muted playsInline />}
      {kind !== 'text' && (
        <>
          <input ref={file} type="file" hidden accept={kind === 'image' ? 'image/webp,image/png,image/jpeg' : 'video/mp4,video/webm'} onChange={upload} />
          <button type="button" className={css.btn} disabled={Boolean(busy)} onClick={() => file.current.click()}>{busy || (kind === 'image' ? 'Choose a new picture' : 'Choose a new video')}</button>
          <p className={css.help}>{kind === 'image' ? 'PNG, JPG or WebP. Use a similar shape to the current picture.' : 'MP4 or WebM, wide format, without sound. Keep it under about 3 MB so the page stays fast. The still picture shown before it plays is in the list too, ending in “poster”.'}</p>
        </>
      )}
      {error && <p role="alert" className={css.bad}>{error}</p>}
      {changed && <button type="button" className={css.quiet} onClick={() => onChange(null)}>Go back to the original</button>}
    </div>
  );
}

export default function AdminApp({ user: signedIn, site, local }) {
  const router = useRouter();
  const [user, setUser] = useState(signedIn);
  const [saved, setSaved] = useState(site.content);
  const [documents, setDocuments] = useState(site.documents);
  const [view, setView] = useState(signedIn.mustChange ? 'settings' : '/');
  const [lang, setLang] = useState('en');
  const [phone, setPhone] = useState(false);
  const [picking, setPicking] = useState(true);
  const [changes, setChanges] = useState({}); // key → { scope, lang, source, value }
  const [page, setPage] = useState({ path: '', items: [] }); // what the frame says it shows
  const [selected, setSelected] = useState(null); // { scope, source }
  const [tab, setTab] = useState('texts'); // texts | documents | links
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const frame = useRef(null);
  const [start, setStart] = useState('/'); // the page the frame opens with; later moves happen inside it
  const [canvas, setCanvas] = useState(null); // the preview area
  const [room, setRoom] = useState(0); // its width

  useEffect(() => {
    if (!canvas) return undefined;
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [canvas]);
  // Computer view shows the page at a computer's width, made smaller to fit.
  const scale = phone || !room ? 1 : Math.min(1, room / DESKTOP);

  const list = Object.values(changes);
  const draft = useMemo(() => applyChanges(saved, Object.values(changes)), [saved, changes]);
  const current = ADMIN_PAGES.find((p) => p.path === view);

  const tell = useCallback((data) => frame.current?.contentWindow?.postMessage({ remevia: true, ...data }, window.location.origin), []);
  const state = useRef({});
  useEffect(() => { state.current = { draft, lang, picking }; });
  useEffect(() => { tell({ type: 'draft', content: draft }); }, [draft, tell]);
  useEffect(() => { tell({ type: 'lang', lang }); }, [lang, tell]);
  useEffect(() => { tell({ type: 'picking', on: picking }); }, [picking, tell]);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || !e.data?.remevia) return;
      if (e.data.type === 'ready') {
        // A freshly loaded page starts from the published text in English: bring it up to date.
        const s = state.current;
        tell({ type: 'draft', content: s.draft });
        tell({ type: 'lang', lang: s.lang });
        tell({ type: 'picking', on: s.picking });
      }
      if (e.data.type === 'page') {
        setPage({ path: e.data.path, items: e.data.items });
        if (ADMIN_PAGES.some((p) => p.path === e.data.path)) setView((v) => (v === 'settings' ? v : e.data.path));
      }
      if (e.data.type === 'pick') { setSelected({ scope: e.data.scope, source: e.data.source }); setTab('texts'); setMessage(null); }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [tell]);

  // Leaving with unpublished changes asks first.
  const unsaved = list.length > 0;
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const open = (path) => {
    setView(path);
    if (path !== 'settings') {
      if (frame.current) frame.current.contentWindow.location.assign(path);
      else setStart(path);
    }
    setSelected(null);
    setQuery('');
    setMessage(null);
    if (tab === 'documents' && !ADMIN_PAGES.find((p) => p.path === path)?.slug) setTab('texts');
  };

  // Pictures and videos are the same in every language.
  const langFor = (source) => (mediaKind(source) === 'text' && !source.startsWith('link:') ? lang : 'en');
  const change = (scope, source, value, original) => {
    const c = { scope, lang: langFor(source), source, value: value === original ? null : value };
    const published = saved[c.scope]?.[c.lang]?.[c.source];
    setMessage(null);
    setChanges((all) => {
      const next = { ...all };
      if ((c.value ?? undefined) === published) delete next[keyOf(c)];
      else next[keyOf(c)] = c;
      return next;
    });
  };

  const empty = list.some((c) => c.value !== null && !c.value.trim());
  const run = async (action, body, text) => {
    setBusy(true);
    setMessage(null);
    try {
      const { content } = await post(action, body);
      setSaved(content);
      setChanges({});
      setMessage({ text });
    } catch (err) {
      setMessage({ bad: true, text: err.message });
    } finally {
      setBusy(false);
    }
  };
  const publish = () => run('content', { changes: list }, 'Published. The website now shows your changes.');
  const undo = () => {
    if (window.confirm('Put the website back to how it was before the last publish? Press it again to return.')) run('undo', {}, 'The website is back to the version before.');
  };
  const discard = () => {
    if (window.confirm('Throw away all changes that are not published yet?')) { setChanges({}); setMessage(null); }
  };
  const signOut = async () => {
    if (unsaved && !window.confirm('You have changes that are not published. Sign out anyway?')) return;
    setChanges({});
    try { await post('logout'); } catch { /* the session had already ended */ }
    router.refresh();
  };

  const valueOf = (item) => draft[item.scope]?.[langFor(item.source)]?.[item.source] ?? item.base;
  const item = selected && page.items.find((i) => i.scope === selected.scope && i.source === selected.source);
  const words = query.trim().toLowerCase();
  const shown = page.items.filter((i) => !words || valueOf(i).toLowerCase().includes(words) || i.source.toLowerCase().includes(words));
  const label = (i) => {
    const kind = mediaKind(i.source);
    if (kind === 'text') return shorten(valueOf(i));
    return `${kind === 'image' ? 'Picture' : 'Video'}: ${i.source.replace(/^video:/, '').split('/').pop()}`;
  };
  const group = (scope, title) => {
    const rows = shown.filter((i) => (i.scope === SHARED) === (scope === SHARED));
    return rows.length > 0 && (
      <details open={scope !== SHARED || Boolean(words)} key={title}>
        <summary>{title} ({rows.length})</summary>
        <ul className={css.list}>
          {rows.map((i) => (
            <li key={i.source}>
              <button type="button" dir="auto" onClick={() => setSelected({ scope: i.scope, source: i.source })}>
                {draft[i.scope]?.[langFor(i.source)]?.[i.source] !== undefined && <i title="Changed from the original" />}
                {label(i)}
              </button>
            </li>
          ))}
        </ul>
      </details>
    );
  };

  return (
    <div className={css.app}>
      <aside className={css.side}>
        <img src="/assets/img/logo.png" alt="Remevia" width="92" height="66" />
        <nav aria-label="Pages">
          <h2>Pages</h2>
          {ADMIN_PAGES.map((p) => (
            <button key={p.path} type="button" disabled={user.mustChange} aria-current={view === p.path ? 'page' : undefined} className={p.slug ? css.sub : undefined} onClick={() => open(p.path)}>{p.label}</button>
          ))}
          <h2>Account</h2>
          <button type="button" aria-current={view === 'settings' ? 'page' : undefined} onClick={() => open('settings')}>Settings</button>
          <a href="/" target="_blank" rel="noopener noreferrer">Open website</a>
          <button type="button" onClick={signOut}>Sign out</button>
        </nav>
      </aside>

      {view === 'settings' ? (
        <Settings user={user} onChanged={() => { setUser((u) => ({ ...u, first: false, mustChange: false })); router.refresh(); }} key={user.id} />
      ) : (
        <>
          <section className={css.stage}>
            <header className={css.bar}>
              <h1>{current?.label}</h1>
              <select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
              <button type="button" className={css.quiet} aria-pressed={phone} onClick={() => setPhone(!phone)}>{phone ? 'Computer view' : 'Phone view'}</button>
              <button type="button" className={css.quiet} aria-pressed={!picking} title="Open menus, answers and tabs on the page, then switch back to edit them" onClick={() => setPicking(!picking)}>{picking ? 'Use page normally' : 'Back to editing'}</button>
              <span className={css.grow} />
              {unsaved
                ? <button type="button" className={css.quiet} disabled={busy} onClick={discard}>Discard</button>
                : <button type="button" className={css.quiet} disabled={busy} onClick={undo}>Undo last publish</button>}
              <button type="button" className={css.primary} disabled={!unsaved || busy || empty} onClick={publish}>{busy ? 'Saving…' : unsaved ? `Publish (${list.length})` : 'Publish'}</button>
            </header>
            {local && <p className={css.note}>Test mode on this computer. Changes here do not touch the live website.</p>}
            {message && <p role="status" className={`${css.note} ${message.bad ? css.bad : css.good}`}>{message.text}</p>}
            <div className={css.canvas} ref={setCanvas}>
              <iframe ref={frame} name={EDIT_FRAME} title={`${current?.label} page`} src={start} className={phone ? css.phone : undefined} style={scale < 1 ? { width: DESKTOP, height: `${100 / scale}%`, transform: `scale(${scale})` } : undefined} />
            </div>
          </section>

          <aside className={css.panel}>
            <div className={css.tabs} role="group" aria-label="What to edit">
              <button type="button" aria-pressed={tab === 'texts'} onClick={() => setTab('texts')}>Text &amp; pictures</button>
              {current?.slug && <button type="button" aria-pressed={tab === 'documents'} onClick={() => setTab('documents')}>Documents</button>}
              <button type="button" aria-pressed={tab === 'links'} onClick={() => setTab('links')}>Links</button>
            </div>
            {tab === 'documents' && current?.slug && <Documents key={current.slug} slug={current.slug} name={current.label} documents={documents} onSaved={(next) => { setDocuments(next); frame.current?.contentWindow.location.reload(); }} />}
            {tab === 'links' && (
              <div className={css.item}>
                <p className={css.help}>Used in the footer and WhatsApp buttons on every page. Press Publish when you are done.</p>
                {LINKS.map((name) => {
                  const source = `link:${name}`;
                  return (
                    <label key={name}>
                      {LINK_FIELDS[name][0]}
                      <input value={draft[SHARED]?.en?.[source] ?? ''} placeholder={LINK_FIELDS[name][1]} onChange={(e) => change(SHARED, source, e.target.value.trim(), '')} />
                    </label>
                  );
                })}
              </div>
            )}
            {tab === 'texts' && (item ? (
              <ItemEditor
                key={`${item.scope}|${item.source}|${lang}`}
                item={item}
                lang={lang}
                value={valueOf(item)}
                changed={valueOf(item) !== item.base}
                onChange={(value) => change(item.scope, item.source, value, item.base)}
                onBack={() => setSelected(null)}
              />
            ) : (
              <div className={css.item}>
                <p className={css.help}>Click any text, picture or video on the page to change it, or choose it here.</p>
                <input type="search" aria-label="Search this page" placeholder="Search this page" value={query} onChange={(e) => setQuery(e.target.value)} />
                {group('page', 'This page')}
                {group(SHARED, 'Header, footer and forms')}
                {page.items.length === 0 && <p className={css.help}>Opening the page…</p>}
              </div>
            ))}
          </aside>
        </>
      )}
    </div>
  );
}
