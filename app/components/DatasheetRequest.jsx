'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLanguage } from '../context/LanguageContext';
import { documentChoices } from '../data/documents';
import { Icon } from './icons';
import WhatsAppContinue from './WhatsAppContinue';

const EVENT = 'remevia:datasheet';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMPTY = { name: '', company: '', phone: '', email: '', web: '', country: '', deliver: 'whatsapp', remevia_hp: '' };

// Any button on the site opens the one shared dialog by firing this event.
// The visitor chooses brochure, MSDS, COA and/or research report of the product (`slug`); `kind` ticks one of them in advance.
// Once their details are saved, the chosen files download straight away.
// `gated` is for a single research report (`doc`, `file`): it asks for the fuller form (organisation, website, country, email or WhatsApp) used for research reports.
export function DatasheetButton({ product, slug, kind, doc, file, gated = false, className = 'btn', style, children }) {
  const open = () => window.dispatchEvent(new CustomEvent(EVENT, { detail: { product, slug, kind, doc, file, gated } }));
  return (
    <button type="button" className={className} style={style} onClick={open} aria-haspopup="dialog">
      {children}
    </button>
  );
}

// Asks for contact details before a document download, and passes the request to the team.
export default function DatasheetRequest() {
  const { t, documents } = useLanguage();
  const pathname = usePathname() || '/';
  const dialog = useRef(null);
  const [request, setRequest] = useState({ product: '', slug: '', doc: '', file: null, gated: false });
  const [picked, setPicked] = useState([]); // kinds ticked: brochure, msds, coa, research
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | sent | failed

  useEffect(() => {
    // Prefill form from localStorage if the user previously submitted
    try {
      const saved = localStorage.getItem('remevia_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          // Only the visitor's own details; never the hidden spam-trap field (older saves had one called "website").
          const keep = Object.fromEntries(Object.entries(parsed).filter(([k, v]) => k in EMPTY && k !== 'remevia_hp' && typeof v === 'string'));
          setForm((prev) => ({ ...prev, ...keep }));
        }
      }
    } catch {}

    const onOpen = (e) => {
      setRequest({
        product: e.detail?.product || '',
        slug: e.detail?.slug || '',
        doc: e.detail?.doc || '',
        file: e.detail?.file || null,
        gated: Boolean(e.detail?.gated),
      });
      setStatus((s) => (s === 'sent' ? 'idle' : s));
      setPicked(e.detail?.kind && !e.detail?.gated ? [e.detail.kind] : []);
      setErrors({});
      dialog.current?.showModal();
    };

    window.addEventListener(EVENT, onOpen);
    return () => window.removeEventListener(EVENT, onOpen);
  }, []);

  const close = () => dialog.current?.close();

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const choices = request.gated ? [] : documentChoices(request.slug, documents);
  const wanted = request.gated
    ? [{ kind: 'research', doc: request.doc, label: request.doc, file: request.file }]
    : choices.filter((c) => picked.includes(c.kind));
  const ready = wanted.filter((d) => d.file);
  const onRequest = wanted.filter((d) => !d.file);
  const docNames = wanted.map((d) => d.doc).join(', ');

  const toggle = (kind) => () => {
    setPicked((p) => (p.includes(kind) ? p.filter((k) => k !== kind) : [...p, kind]));
    setErrors((er) => ({ ...er, docs: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    const viaEmail = request.gated && form.deliver === 'email';
    // A copy of the chosen documents is also emailed, so the address is needed.
    const needsEmail = viaEmail || !request.gated;
    if (!wanted.length) er.docs = 'Select at least one document.';
    if (!form.name.trim()) er.name = 'Enter your name.';
    if (!form.company.trim()) er.company = request.gated ? 'Enter your organisation name.' : 'Enter your company name.';
    if (request.gated && !form.country.trim()) er.country = 'Enter your country.';
    if (!viaEmail && form.phone.replace(/\D/g, '').length < 7) er.phone = 'Enter your WhatsApp number with country code.';
    if ((needsEmail || form.email.trim()) && !EMAIL.test(form.email.trim())) er.email = 'Enter a valid email address.';
    setErrors(er);
    if (Object.keys(er).length) return;

    setStatus('sending');
    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          // The API needs a phone number; for email delivery the email stands in for it.
          phone: form.phone.trim() || (viaEmail ? `email: ${form.email.trim()}` : ''),
          deliver: request.gated ? form.deliver : 'download',
          doc: docNames,
          kind: 'document',
          type: 'Document request',
          products: request.product ? [request.product] : [],
          page: pathname,
        }),
      });

      if (res.ok) {
        // Save user details so they don't have to fill them again in this session
        try {
          localStorage.setItem('remevia_user', JSON.stringify({ ...form, remevia_hp: undefined }));
        } catch {}

        setStatus('sent');
        // Save the files straight away. They are same-site links, so no new tab and no pop-up blocker.
        // A short gap between them, because browsers drop downloads that start at the same moment.
        ready.forEach((d, i) => setTimeout(() => {
          const a = document.createElement('a');
          a.href = d.file;
          a.download = '';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }, i * 1200));
      } else {
        setStatus('failed');
      }
    } catch {
      setStatus('failed');
    }
  };

  const field = (key, label, props = {}) => (
    <label className={`field ${errors[key] ? 'has-error' : ''}`}>
      {t(label)}
      <input name={key} value={form[key]} onChange={set(key)} {...props} />
      {errors[key] && <span className="err">{t(errors[key])}</span>}
    </label>
  );

  const title = [request.product, request.gated && t(request.doc)].filter(Boolean).join(' · ');
  const about = [request.product, docNames].filter(Boolean).join(' · ');

  return (
    <dialog
      ref={dialog}
      className="popup popup--enquiry popup--sheet"
      aria-labelledby="sheet-title"
      onClick={(e) => { if (e.target === dialog.current) close(); }}
    >
      <button type="button" className="popup__close" onClick={close} aria-label={t("Close")}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>

      {status === 'sent' ? (
        <div className="enq__done" role="status">
          <span className="popup__tick" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
          </span>
          {ready.length > 0 ? (
            <>
              <h2 id="sheet-title">{t("Thank you. Your download has started.")}</h2>
              {form.email.trim() && <p>{t("A copy is also on its way to {to}.", { to: form.email.trim() })}</p>}
              {request.gated && form.deliver !== 'email' && <p>{t("Our team will also send a copy to your WhatsApp.")}</p>}
              {onRequest.length > 0 && <p>{t("Our team will send you: {docs}.", { docs: onRequest.map((d) => t(d.doc)).join(', ') })}</p>}
              {ready.map((d) => (
                <a key={d.kind} className="btn btn--grad" href={d.file} download>
                  <Icon name="download" size={18} /> {t("Download {doc}", { doc: t(d.doc) })}
                </a>
              ))}
              <WhatsAppContinue name={form.name} company={form.company} about={about} />
              <button type="button" className="btn btn--ghost" onClick={close}>{t("Continue to the website")}</button>
            </>
          ) : (
            <>
              <h2 id="sheet-title">{t("Thank you. We will send the document to your WhatsApp shortly.")}</h2>
              <WhatsAppContinue name={form.name} company={form.company} about={about} />
              <button type="button" className="btn btn--ghost" onClick={close}>{t("Continue to the website")}</button>
            </>
          )}
        </div>
      ) : (
        <form className="enq" onSubmit={submit} noValidate>
          <div className="enq__head">
            <span className="sheet__badge"><Icon name="file" size={18} />{title}</span>
            <h2 id="sheet-title">
              {request.gated ? t("Get the research report") : t("Download documents")}
            </h2>
            <p>
              {request.gated
                  ? t("Tell us who you are and where to send it. The report downloads as soon as you submit.")
                  : t("Choose your documents and share your details. They download straight away and we also email you a copy.")}
            </p>
          </div>

          {!request.gated && (
            <fieldset className={`field enq__docs full ${errors.docs ? 'has-error' : ''}`}>
              <legend>{t("What would you like to download? *")}</legend>
              {choices.map((c) => (
                <label key={c.kind} className={picked.includes(c.kind) ? 'is-on' : ''}>
                  <input type="checkbox" name="docs" value={c.kind} checked={picked.includes(c.kind)} onChange={toggle(c.kind)} />
                  <span>{t(c.label)}</span>
                  {!c.file && <small>{t("On request")}</small>}
                </label>
              ))}
              {errors.docs && <span className="err" role="alert">{t(errors.docs)}</span>}
            </fieldset>
          )}

          {field('name', 'Full name *', { autoComplete: 'name', required: true })}
          {field('company', request.gated ? 'Organisation name *' : 'Company name *', { autoComplete: 'organization', required: true })}
          {request.gated && field('web', 'Website (optional)', { type: 'url', autoComplete: 'url', placeholder: 'www.example.com' })}
          {request.gated && field('country', 'Country of residence *', { autoComplete: 'country-name', required: true })}
          {request.gated && (
            <fieldset className="field enq__deliver full">
              <legend>{t("Send the report to my")}</legend>
              <label><input type="radio" name="deliver" value="whatsapp" checked={form.deliver !== 'email'} onChange={set('deliver')} /> {t("WhatsApp")}</label>
              <label><input type="radio" name="deliver" value="email" checked={form.deliver === 'email'} onChange={set('deliver')} /> {t("Email")}</label>
            </fieldset>
          )}
          {(!request.gated || form.deliver !== 'email')
            && field('phone', 'WhatsApp number *', { type: 'tel', autoComplete: 'tel', inputMode: 'tel', placeholder: '+91 98765 43210', required: true })}
          {field('email', (!request.gated || form.deliver === 'email') ? 'Email *' : 'Email (optional)', { type: 'email', autoComplete: 'email' })}

          {/* Honeypot: hidden from people, filled in by bots */}
          <input className="enq__trap" name="remevia_hp" tabIndex="-1" autoComplete="new-password" value={form.remevia_hp} onChange={set('remevia_hp')} aria-hidden="true" />

          {status === 'failed' && (
            <p className="enq__fail full" role="alert">{t("Something went wrong. Please try again or email care@remevia.in.")}</p>
          )}

          <button className="btn btn--grad full" type="submit" disabled={status === 'sending'}>
            {status === 'sending'
              ? t("Sending…")
              : t("Download")}
          </button>
        </form>
      )}
    </dialog>
  );
}