'use client';

import React, { useRef, useState } from 'react';
import { documentsOf, docKey, fileUrl } from '../data/documents';
import { newId, post, uploadFile } from './api';
import css from './admin.module.css';

const KINDS = [
  { kind: 'brochure', label: 'Product brochure' },
  { kind: 'msds', label: 'MSDS (Material Safety Data Sheet)' },
  { kind: 'coa', label: 'COA (Certificate of Analysis)' },
  { kind: 'research', label: 'Research report', note: 'Also offered in the download form. Its own button asks for a few more details' },
];

const size = (bytes) => (bytes ? `${(bytes / 1048576).toFixed(bytes < 1048576 ? 2 : 1)} MB` : '');

/** The files visitors can download for one product. Every change here is live straight away. */
export default function Documents({ slug, name, documents, onSaved }) {
  const items = documentsOf(slug, documents);
  const input = useRef(null);
  const target = useRef(null);
  const [busy, setBusy] = useState(null); // { key, text }
  const [message, setMessage] = useState(null); // { bad, text }
  const [title, setTitle] = useState('');

  const save = async (next, text) => {
    const { documents: saved } = await post('documents', { slug, items: next });
    onSaved(saved);
    setMessage({ text });
  };

  const choose = (item) => {
    target.current = item;
    input.current.value = '';
    input.current.click();
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    const { kind, key, label } = target.current;
    if (!file) return;
    setMessage(null);
    if (!/\.pdf$/i.test(file.name)) { setMessage({ bad: true, text: 'Choose a PDF file.' }); return; }
    setBusy({ key, text: 'Uploading…' });
    try {
      const up = await uploadFile(file, 'document', { slug, onProgress: (p) => setBusy({ key, text: `Uploading ${p}%` }) });
      const old = items.find((d) => docKey(d) === key);
      const item = { ...up, kind, ...(kind === 'other' ? { title: label } : old?.title ? { title: old.title } : {}) };
      const next = old ? items.map((d) => (d === old ? item : d)) : [...items, item];
      await save(next, `${label} is updated on the website.`);
      if (kind === 'other' && !old) setTitle('');
    } catch (err) {
      setMessage({ bad: true, text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (item, label) => {
    if (!window.confirm(`Take "${label}" off the website? Visitors will no longer be able to download it.`)) return;
    setBusy({ key: docKey(item), text: 'Removing…' });
    setMessage(null);
    try {
      await save(items.filter((d) => d !== item), `${label} was taken off the website.`);
    } catch (err) {
      setMessage({ bad: true, text: err.message });
    } finally {
      setBusy(null);
    }
  };

  const row = ({ kind, label, note }, item) => {
    const key = item ? docKey(item) : kind;
    const working = busy?.key === key;
    return (
      <li key={key} className={css.doc}>
        <div>
          <b>{label}</b>
          {item
            ? <a href={fileUrl(item.file)} target="_blank" rel="noopener noreferrer">{item.name || item.file.split('/').pop()} {size(item.size)}</a>
            : <small>{kind === 'research' ? 'Not uploaded.' : 'Not uploaded. The website shows “On request”.'}</small>}
          {note && <small>{note}</small>}
        </div>
        <span className={css.docBtns}>
          <button type="button" className={css.btn} disabled={Boolean(busy)} onClick={() => choose({ kind, key, label })}>
            {working ? busy.text : item ? 'Replace' : 'Upload PDF'}
          </button>
          {item && <button type="button" className={css.quiet} disabled={Boolean(busy)} onClick={() => remove(item, label)}>Remove</button>}
        </span>
      </li>
    );
  };

  const others = items.filter((d) => d.kind === 'other');
  const taken = [...others.map((d) => d.title), ...KINDS.map((k) => k.label), 'MSDS', 'COA'].some((x) => x.toLowerCase() === title.trim().toLowerCase());

  return (
    <div className={css.docs}>
      <p className={css.help}>
        These files are used for {name} downloads on the website and in the email sent to the customer. Changes here go live straight away.
      </p>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} />
      <ul>
        {KINDS.map((k) => row(k, items.find((d) => d.kind === k.kind)))}
        {others.map((d) => row({ kind: 'other', label: d.title }, d))}
      </ul>
      <form
        className={css.addDoc}
        onSubmit={(e) => { e.preventDefault(); if (title.trim() && !taken) choose({ kind: 'other', key: newId(), label: title.replace(/[,\s]+/g, ' ').trim() }); }}
      >
        <label>
          Add another document
          <input value={title} maxLength={120} placeholder="Name, for example: Dosage chart" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <button type="submit" className={css.btn} disabled={!title.trim() || taken || Boolean(busy)}>{busy && !items.some((d) => docKey(d) === busy.key) && !KINDS.some((k) => k.kind === busy.key) ? busy.text : 'Choose PDF'}</button>
        {taken && <small className={css.bad}>There is already a document with this name.</small>}
      </form>
      {message && <p role="status" className={message.bad ? css.bad : css.good}>{message.text}</p>}
    </div>
  );
}
