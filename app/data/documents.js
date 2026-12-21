// Product documents (English file names, as requested by Remevia).
// Files are served from Firebase Storage (bucket remevia-website.firebasestorage.app, same paths
// as /public: docs/...). Set NEXT_PUBLIC_FILES_BASE=local to serve them from the site's /public
// folder instead, or to another base URL.

export const FIREBASE_FILES = 'https://firebasestorage.googleapis.com/v0/b/remevia-website.firebasestorage.app/o/';
const RAW_BASE = process.env.NEXT_PUBLIC_FILES_BASE || FIREBASE_FILES;
const FILES_BASE = (RAW_BASE === 'local' ? '/' : RAW_BASE).replace(/\/?$/, '/');

export const fileUrl = (path) => (FILES_BASE.includes('firebasestorage.googleapis.com')
  ? `${FILES_BASE}${encodeURIComponent(path)}?alt=media`
  : `${FILES_BASE}${path}`);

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

export const docFor = (slug, kind) => (DOCUMENTS[slug] || []).find((d) => d.kind === kind);

// Same-site link that saves the PDF to the visitor's device (see app/api/document/route.js).
export const downloadUrl = (slug, kind) => `/api/document?product=${encodeURIComponent(slug)}&kind=${encodeURIComponent(kind)}`;

// The documents a visitor can choose from in the download form. `file` is missing when Remevia has not
// supplied that document yet: it shows as "On request" and the team sends it.
// `doc` is the name sent with the enquiry; app/api/enquiry/route.js matches on it.
export const documentChoices = (slug) => [
  { kind: 'brochure', doc: 'Product brochure', label: 'Product brochure' },
  { kind: 'msds', doc: 'MSDS', label: 'MSDS (Material Safety Data Sheet)' },
  { kind: 'coa', doc: 'COA', label: 'COA (Certificate of Analysis)' },
].map((choice) => ({ ...choice, file: docFor(slug, choice.kind) ? downloadUrl(slug, choice.kind) : null }));
