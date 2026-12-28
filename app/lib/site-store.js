// Where the admin's work is kept: page edits, product documents and the login.
//
//  - On the live site: Firestore collection "admin" and Firebase Storage, with the Firebase Admin key
//    (FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY, see app/lib/firebase.js). The security rules
//    keep that collection closed to everyone else.
//  - While developing without that key: files in .admin-data/ and public/local-files/ on this
//    computer, so nothing on the live site changes.
//  - Live without the key: read-only. The website shows its built-in text and /admin explains the setup.

import { cache } from 'react';
import { mkdir, readFile, rename, writeFile, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { firebaseAdminConfigured, admin, bucket } from './firebase';

const LOCAL_ALLOWED = process.env.NODE_ENV !== 'production' || process.env.ADMIN_LOCAL === '1';
export const storeMode = firebaseAdminConfigured ? 'firebase' : LOCAL_ALLOWED ? 'local' : 'none';

const localPath = (name) => join(process.cwd(), '.admin-data', `${name}.json`);

export async function readStore(name) {
  if (storeMode === 'firebase') {
    const snap = await (await admin()).collection('admin').doc(name).get();
    return snap.exists ? JSON.parse(snap.data().json) : null;
  }
  if (storeMode === 'local') {
    try {
      return JSON.parse(await readFile(localPath(name), 'utf8'));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  }
  return null;
}

// Reads a document, passes it to `change`, and saves what it returns, so two people saving at the
// same moment do not overwrite each other. With `backup`, the previous version is kept for "Undo".
export async function updateStore(name, change, { backup = false } = {}) {
  if (storeMode === 'none') throw new Error('Storage is not set up.');
  if (storeMode === 'firebase') {
    const db = await admin();
    const ref = db.collection('admin').doc(name);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const before = snap.exists ? JSON.parse(snap.data().json) : null;
      const next = change(before);
      const updatedAt = new Date().toISOString();
      if (backup) tx.set(db.collection('admin').doc(`${name}-previous`), { json: JSON.stringify(before ?? {}), updatedAt });
      tx.set(ref, { json: JSON.stringify(next), updatedAt });
      return next;
    });
  }
  const before = await readStore(name);
  const next = change(before);
  await mkdir(dirname(localPath(name)), { recursive: true });
  if (backup) await writeFile(localPath(`${name}-previous`), JSON.stringify(before ?? {}, null, 2));
  await writeFile(`${localPath(name)}.tmp`, JSON.stringify(next, null, 2));
  await rename(`${localPath(name)}.tmp`, localPath(name));
  return next;
}

// What the public pages need. If Firebase is set up but cannot be read this throws on purpose:
// Next.js then keeps showing the last good version of the page instead of losing the edits.
export const getSite = cache(async () => {
  const [content, documents] = await Promise.all([readStore('content'), readStore('documents')]);
  return { content: content || {}, documents: documents || {} };
});

const TYPES = { pdf: 'application/pdf', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', webm: 'video/webm' };

// Files arrive in pieces, because the host accepts at most 4.5 MB per request. The last piece joins
// them into one file. Returns the file's address, or null while more pieces are expected.
export async function savePiece({ id, index, total, path, data }) {
  if (storeMode === 'local') {
    const target = join(process.cwd(), 'public', 'local-files', path);
    await mkdir(dirname(target), { recursive: true });
    await (index === 0 ? writeFile : appendFile)(target, data);
    return index === total - 1 ? `/local-files/${path}` : null;
  }
  const store = await bucket();
  const contentType = TYPES[path.split('.').pop()];
  const metadata = { contentType, cacheControl: 'public, max-age=31536000, immutable' };
  if (total === 1) {
    await store.file(path).save(data, { resumable: false, metadata });
    return path;
  }
  const piece = (i) => store.file(`admin-uploads/${id}/${String(i).padStart(3, '0')}`);
  await piece(index).save(data, { resumable: false });
  if (index < total - 1) return null;
  const pieces = Array.from({ length: total }, (_, i) => piece(i));
  await store.combine(pieces, store.file(path));
  await store.file(path).setMetadata(metadata);
  await Promise.all(pieces.map((p) => p.delete({ ignoreNotFound: true })));
  return path;
}
