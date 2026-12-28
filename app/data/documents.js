// Product documents (English file names, as requested by Remevia).
// Files are served from Firebase Storage (bucket remevia-website.firebasestorage.app, same paths
// as /public: docs/...). Set NEXT_PUBLIC_FILES_BASE=local to serve them from the site's /public
// folder instead, or to another base URL.

export const FIREBASE_FILES = 'https://firebasestorage.googleapis.com/v0/b/remevia-website.firebasestorage.app/o/';
const RAW_BASE = process.env.NEXT_PUBLIC_FILES_BASE || FIREBASE_FILES;
const FILES_BASE = (RAW_BASE === 'local' ? '/' : RAW_BASE).replace(/\/?$/, '/');

// Files uploaded while developing (/local-files/...) and full addresses are used as they are.
export const fileUrl = (path) => (/^(\/|https:)/.test(path) ? path : FILES_BASE.includes('firebasestorage.googleapis.com')
  ? `${FILES_BASE}${encodeURIComponent(path)}?alt=media`
  : `${FILES_BASE}${path}`);

// True for files that belong to the site: its Firebase folders, or a local upload while developing.
export const isStoredFile = (path) => typeof path === 'string'
  && /^(docs|assets\/img|assets\/video|\/local-files)\/[\w\-./]{1,300}$/.test(path) && !path.includes('..');

// The documents the site starts with. Uploads made in /admin replace a product's whole list and are
// passed to the functions below as `saved` (see getSite in app/lib/site-store.js).
// kind: brochure | msds | coa | research. Research reports need the fuller form (gated: true).
export const DOCUMENTS = {
  tltreat: [
    { kind: 'brochure', file: 'docs/tltreat/TLTREAT-Brochure-2026-12.pdf' },
    { kind: 'msds', file: 'docs/tltreat/TLTREAT-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/tltreat/TLTREAT-COA-2026-12.pdf' },
    { kind: 'research', file: 'docs/tltreat/TLTREAT-Research-Report.pdf', title: 'TL TREAT research report', gated: true },
  ],
  'curtect-crd': [
    { kind: 'brochure', file: 'docs/curtect-crd/CURTECT-CRD-Brochure-2026-12.pdf' },
    { kind: 'msds', file: 'docs/curtect-crd/CURTECT-CRD-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/curtect-crd/CURTECT-CRD-COA-2026-12.pdf' },
  ],
  'eksit-crd': [
    { kind: 'brochure', file: 'docs/eksit-crd/EKSIT-CRD-Brochure.pdf' },
    { kind: 'msds', file: 'docs/eksit-crd/EKSIT-CRD-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/eksit-crd/EKSIT-CRD-COA-2026-12.pdf' },
  ],
  tlegg: [
    { kind: 'brochure', file: 'docs/tlegg/TLEGG-Brochure-2026-12.pdf' },
    { kind: 'msds', file: 'docs/tlegg/TLEGG-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/tlegg/TLEGG-COA-2026-12.pdf' },
    { kind: 'research', file: 'docs/tlegg/TLEGG-Egg-Yolk-Colour-Trial-Report.pdf', title: 'TL EGG egg yolk colour trial report', gated: true },
  ],
  'tl-healer': [
    { kind: 'brochure', file: 'docs/tl-healer/TL-HEALER-Brochure.pdf' },
    { kind: 'msds', file: 'docs/tl-healer/TL-HEALER-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/tl-healer/TL-HEALER-COA-2026-12.pdf' },
  ],
  tlrepeal: [
    { kind: 'brochure', file: 'docs/tlrepeal/TLREPEAL-Brochure-2026-12.pdf' },
    { kind: 'msds', file: 'docs/tlrepeal/TLREPEAL-MSDS-2026-12.pdf' },
    { kind: 'coa', file: 'docs/tlrepeal/TLREPEAL-COA-2026-12.pdf' },
  ],
};

export const documentsOf = (slug, saved) => (saved && Object.hasOwn(saved, slug) ? saved[slug] : DOCUMENTS[slug]) || [];

// What identifies a document in links: its kind, or its id for extra documents (kind "other").
export const docKey = (item) => (item.kind === 'other' ? item.id : item.kind);
export const docFor = (slug, key, saved) => documentsOf(slug, saved).find((d) => docKey(d) === key);

// Same-site link that saves the PDF to the visitor's device (see app/api/document/route.js). `v` changes
// with every upload, so nobody is given a remembered copy of the old file.
export const downloadUrl = (slug, item) => `/api/document?product=${encodeURIComponent(slug)}&kind=${encodeURIComponent(docKey(item))}${item.id ? `&v=${item.id}` : ''}`;

// The documents a visitor can choose from in the download form. `file` is missing when Remevia has not
// supplied that document yet: it shows as "On request" and the team sends it.
// `doc` is the name sent with the enquiry; app/api/enquiry/route.js matches on it.
export const documentChoices = (slug, saved) => [
  ...[
    { kind: 'brochure', doc: 'Product brochure', label: 'Product brochure' },
    { kind: 'msds', doc: 'MSDS', label: 'MSDS (Material Safety Data Sheet)' },
    { kind: 'coa', doc: 'COA', label: 'COA (Certificate of Analysis)' },
  ].map((choice) => ({ ...choice, item: docFor(slug, choice.kind, saved) })),
  // Only products that have a research report offer it (TL TREAT and TL EGG).
  ...documentsOf(slug, saved).filter((d) => d.kind === 'research').map((item) => ({ kind: 'research', doc: 'Research report', label: item.title || 'Research report', item })),
  ...documentsOf(slug, saved).filter((d) => d.kind === 'other').map((item) => ({ kind: item.id, doc: item.title, label: item.title, item })),
].map(({ item, ...choice }) => ({ ...choice, file: item ? downloadUrl(slug, item) : null }));
