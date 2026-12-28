// Edits made in /admin, stored as { [scope]: { [language]: { [original text]: new text } } }.
// scope is a page's path ("/", "/products/tltreat"), or "all" for the parts shared by every page
// (header, footer, forms, pop-ups). Pictures and videos work the same way: the "original text" is
// the path in the code ("/assets/img/logo.png", "video:tl-egg-card"). Links use "link:instagram".

export const SHARED = 'all';
export const LINKS = ['linkedin', 'youtube', 'instagram', 'facebook', 'whatsapp'];

// Page list shown in the admin, in menu order.
export const ADMIN_PAGES = [
  { path: '/', label: 'Home' },
  { path: '/products', label: 'Products' },
  { path: '/products/tltreat', label: 'TL TREAT', slug: 'tltreat' },
  { path: '/products/curtect-crd', label: 'CURTECT-CRD', slug: 'curtect-crd' },
  { path: '/products/eksit-crd', label: 'EKSIT-CRD', slug: 'eksit-crd' },
  { path: '/products/tlegg', label: 'TL EGG', slug: 'tlegg' },
  { path: '/products/tlrepeal', label: 'TL REPEAL', slug: 'tlrepeal' },
  { path: '/products/tl-healer', label: 'TL HEALER', slug: 'tl-healer' },
  { path: '/science', label: 'Science' },
  { path: '/calculator', label: 'Calculator' },
  { path: '/about', label: 'About' },
  { path: '/contact', label: 'Contact' },
];

// The forms, emails and downloads recognise a product by its name, so names are not editable.
export const PRODUCT_NAMES = ['TL TREAT', 'CURTECT-CRD', 'EKSIT-CRD', 'TL EGG', 'TL REPEAL', 'TL HEALER'];

export const mediaKind = (source) => {
  if (source.startsWith('/assets/img/')) return 'image';
  if (source.startsWith('/assets/video/') || source.startsWith('video:')) return 'video';
  return 'text';
};

// Applies changes [{ scope, lang, source, value }] to a copy of the content. A value of null goes
// back to the original.
export function applyChanges(content, changes) {
  const next = structuredClone(content || {});
  for (const { scope, lang, source, value } of changes) {
    const texts = ((next[scope] ??= {})[lang] ??= {});
    if (value === null) delete texts[source];
    else texts[source] = value;
    if (!Object.keys(texts).length) delete next[scope][lang];
    if (!Object.keys(next[scope]).length) delete next[scope];
  }
  return next;
}
