// Product documents (English file names, as requested by Remevia).
// Files live under FILES_BASE: the site's own /docs folder for now, or Firebase Storage once the
// project's billing (Blaze) is active — set NEXT_PUBLIC_FILES_BASE to
// https://firebasestorage.googleapis.com/v0/b/remevia-website.firebasestorage.app/o/
// and upload the same paths (docs/...) to the bucket.

const FILES_BASE = (process.env.NEXT_PUBLIC_FILES_BASE || '/').replace(/\/?$/, '/');

export const fileUrl = (path) => (FILES_BASE.includes('firebasestorage.googleapis.com')
  ? `${FILES_BASE}${encodeURIComponent(path)}?alt=media`
  : `${FILES_BASE}${path}`);

// kind: brochure | msds | coa | research. Research reports need the fuller form (gated: true).
export const DOCUMENTS = {
  tltreat: [
    { kind: 'brochure', file: 'docs/tltreat/TLTREAT-Brochure.pdf' },
    { kind: 'msds', file: 'docs/tltreat/TLTREAT-MSDS.pdf' },
    { kind: 'coa', file: 'docs/tltreat/TLTREAT-COA.pdf' },
    { kind: 'research', file: 'docs/tltreat/TLTREAT-Research-Report.pdf', title: 'TLTREAT research report', gated: true },
  ],
  'curtect-crd': [
    { kind: 'msds', file: 'docs/curtect-crd/CURTECT-CRD-MSDS.pdf' },
    { kind: 'coa', file: 'docs/curtect-crd/CURTECT-CRD-COA.pdf' },
  ],
  'eksit-crd': [
    { kind: 'brochure', file: 'docs/eksit-crd/EKSIT-CRD-Brochure.pdf' },
  ],
  tlegg: [
    { kind: 'brochure', file: 'docs/tlegg/TLEGG-Brochure.pdf' },
    { kind: 'msds', file: 'docs/tlegg/TLEGG-MSDS.pdf' },
    // COA: not on the site yet (shows "On request").
    { kind: 'research', file: 'docs/tlegg/TLEGG-Egg-Yolk-Colour-Trial-Report.pdf', title: 'TLEGG egg yolk colour trial report', gated: true },
  ],
  'tl-healer': [
    { kind: 'brochure', file: 'docs/tl-healer/TL-HEALER-Brochure.pdf' },
    { kind: 'msds', file: 'docs/tl-healer/TL-HEALER-MSDS.pdf' },
    { kind: 'coa', file: 'docs/tl-healer/TL-HEALER-COA.pdf' },
  ],
  tlrepeal: [
    { kind: 'brochure', file: 'docs/tlrepeal/TLREPEAL-Brochure.pdf' },
    { kind: 'msds', file: 'docs/tlrepeal/TLREPEAL-MSDS.pdf' },
    { kind: 'coa', file: 'docs/tlrepeal/TLREPEAL-COA.pdf' },
  ],
};

export const docFor = (slug, kind) => (DOCUMENTS[slug] || []).find((d) => d.kind === kind);
