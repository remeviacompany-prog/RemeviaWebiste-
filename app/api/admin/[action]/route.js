import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { blocked, otherSite } from '../../../lib/guard';
import { changeAccount, currentAdmin, login, logout } from '../../../lib/admin-auth';
import { readStore, savePiece, storeMode, updateStore } from '../../../lib/site-store';
import { ADMIN_PAGES, applyChanges, LINKS, mediaKind, PRODUCT_NAMES, SHARED } from '../../../data/site-content';
import { DOCUMENTS, isStoredFile } from '../../../data/documents';
import { LANGUAGES } from '../../../i18n/languages';

// Everything the admin page saves: POST /api/admin/login, logout, account, content, undo, documents, upload.
// All but login need the admin's session cookie.

export const maxDuration = 60;

const fail = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });
const SCOPES = new Set([SHARED, ...ADMIN_PAGES.map((p) => p.path)]);
const LANGS = new Set(LANGUAGES.map((l) => l.code));
const KINDS = ['brochure', 'msds', 'coa', 'research', 'other'];
const MB = 1024 * 1024;

// Pages are ready-made; this has them rebuilt with the new content on their next visit.
const refreshSite = () => revalidatePath('/', 'layout');

function checkChange({ scope, lang, source, value } = {}) {
  if (!SCOPES.has(scope) || !LANGS.has(lang)) return 'Unknown page or language.';
  if (typeof source !== 'string' || !source || source.length > 4000 || source === '__proto__') return 'Unknown text.';
  if (PRODUCT_NAMES.includes(source)) return 'Product names cannot be changed here.';
  if (value === null) return null;
  if (typeof value !== 'string' || !value.trim() || value.length > 6000) return 'The text is empty or too long.';
  if (mediaKind(source) !== 'text' && !isStoredFile(value)) return 'That file was not uploaded here.';
  if (source.startsWith('link:')) {
    const name = source.slice(5);
    if (!LINKS.includes(name)) return 'Unknown link.';
    if (name === 'whatsapp' ? !/^\d{8,15}$/.test(value) : !/^https:\/\/[^\s"<>]+$/.test(value)) return `The ${name} link is not valid.`;
  }
  return null;
}

async function saveContent(body) {
  const changes = Array.isArray(body.changes) ? body.changes : [];
  if (!changes.length || changes.length > 2000) return fail('Nothing to publish.');
  for (const change of changes) {
    const problem = checkChange(change);
    if (problem) return fail(problem);
  }
  const content = await updateStore('content', (current) => {
    const next = applyChanges(current, changes);
    // Firestore keeps at most 1 MB in one document.
    if (Buffer.byteLength(JSON.stringify(next)) > 900000) throw new Error('Too much content is stored.');
    return next;
  }, { backup: true });
  refreshSite();
  return NextResponse.json({ ok: true, content });
}

async function undoContent() {
  const previous = await readStore('content-previous');
  if (!previous) return fail('There is no earlier version yet.');
  const content = await updateStore('content', () => previous, { backup: true });
  refreshSite();
  return NextResponse.json({ ok: true, content });
}

async function saveDocuments(body) {
  const { slug, items } = body;
  if (!Object.hasOwn(DOCUMENTS, slug) || !Array.isArray(items) || items.length > 30) return fail('Unknown product.');
  const clean = [];
  for (const item of items) {
    if (!KINDS.includes(item?.kind) || !isStoredFile(item.file)) return fail('That document is not valid.');
    if (item.kind !== 'other' && clean.some((d) => d.kind === item.kind)) return fail('Only one file of each type is allowed.');
    // Commas separate documents in enquiries, so titles cannot contain them.
    const title = String(item.title || '').replace(/[,\s]+/g, ' ').trim().slice(0, 120);
    if (item.kind === 'other' && (!title || clean.some((d) => d.title === title))) return fail('Give each extra document its own name.');
    clean.push({
      kind: item.kind,
      file: item.file,
      ...(title ? { title } : {}),
      ...(/^[a-z0-9]{6,40}$/.test(item.id || '') ? { id: item.id } : {}),
      ...(item.name ? { name: String(item.name).replace(/[^\w.\- ]/g, '').slice(0, 120) } : {}),
      ...(Number(item.size) > 0 ? { size: Number(item.size) } : {}),
      ...(item.kind === 'research' ? { gated: true } : {}),
    });
    if (item.kind === 'other' && !clean.at(-1).id) return fail('That document is not valid.');
  }
  const documents = await updateStore('documents', (current) => ({ ...current, [slug]: clean }));
  refreshSite();
  return NextResponse.json({ ok: true, documents });
}

// First bytes of each allowed file type, so a renamed file of another kind is refused.
const STARTS = {
  pdf: (b) => b.subarray(0, 1024).includes('%PDF-'),
  png: (b) => b.subarray(1, 4).toString('latin1') === 'PNG',
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8,
  webp: (b) => b.subarray(8, 12).toString('latin1') === 'WEBP',
  mp4: (b) => b.subarray(4, 8).toString('latin1') === 'ftyp',
  webm: (b) => b.readUInt32BE(0) === 0x1a45dfa3,
};
const UPLOADS = {
  document: { types: ['pdf'], max: 40 * MB, folder: (slug) => `docs/${slug}` },
  image: { types: ['webp', 'png', 'jpg'], max: 10 * MB, folder: () => 'assets/img/admin' },
  video: { types: ['mp4', 'webm'], max: 40 * MB, folder: () => 'assets/video/admin' },
};
const PIECE = 3 * MB;

async function upload(request) {
  const q = new URL(request.url).searchParams;
  const rule = Object.hasOwn(UPLOADS, q.get('for') || '') ? UPLOADS[q.get('for')] : null;
  const [index, total] = [Number(q.get('piece')), Number(q.get('pieces'))];
  const id = q.get('id') || '';
  const slug = q.get('slug') || '';
  const ext = (q.get('name') || '').split('.').pop().toLowerCase().replace('jpeg', 'jpg');
  if (!rule || !/^[a-z0-9]{10,40}$/.test(id) || (q.get('for') === 'document' && !Object.hasOwn(DOCUMENTS, slug))) return fail('That upload is not valid.');
  if (!rule.types.includes(ext)) return fail(`Choose a ${rule.types.join(', ').toUpperCase()} file.`);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total) return fail('That upload is not valid.');
  if ((total - 1) * PIECE >= rule.max) return fail(`The file is too big. The limit is ${rule.max / MB} MB.`);
  const data = Buffer.from(await request.arrayBuffer());
  if (!data.length || data.length > PIECE) return fail('That upload is not valid.');
  if (index === 0 && (data.length < 12 || !STARTS[ext](data))) return fail(`This is not a real ${ext.toUpperCase()} file.`);

  const base = q.get('name').replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'file';
  const file = await savePiece({ id, index, total, data, path: `${rule.folder(slug)}/${base}-${id.slice(0, 10)}.${ext}` });
  return NextResponse.json({ ok: true, file, name: `${base}.${ext}` });
}

export async function POST(request, { params }) {
  const { action } = await params;
  if (otherSite(request)) return fail('Not allowed.', 403);
  if (storeMode === 'none') return fail('The admin is not set up on this server yet.', 503);
  try {
    if (action === 'login') {
      const stop = blocked(request, 'admin-login');
      if (stop) return fail(stop.error, stop.status);
      const body = await request.json();
      const ok = await login(String(body.id || '').trim().slice(0, 200), String(body.password || '').slice(0, 200));
      return ok ? NextResponse.json({ ok: true }) : fail('Wrong ID or password.', 401);
    }

    const user = await currentAdmin();
    if (!user) return fail('Please sign in again.', 401);
    if (action === 'logout') {
      await logout();
      return NextResponse.json({ ok: true });
    }
    if (action === 'account') {
      const stop = blocked(request, 'admin-account');
      if (stop) return fail(stop.error, stop.status);
      const body = await request.json();
      const problem = await changeAccount({ current: String(body.current || ''), email: String(body.email || '').trim(), password: String(body.password || '') });
      return problem ? fail(problem) : NextResponse.json({ ok: true });
    }
    if (user.mustChange) return fail('Choose your own email and password in Settings first.', 403);
    if (action === 'upload') return await upload(request);
    if (action === 'content') return await saveContent(await request.json());
    if (action === 'undo') return await undoContent();
    if (action === 'documents') return await saveDocuments(await request.json());
    return fail('Not found.', 404);
  } catch (err) {
    console.error(`[admin] ${action} failed`, err?.message || err);
    return fail('It could not be saved. Please try again.', 500);
  }
}
