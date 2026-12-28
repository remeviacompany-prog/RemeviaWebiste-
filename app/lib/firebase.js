// Firebase for the website's server routes: saves enquiries, datasheet requests and newsletter
// sign-ups in Firestore so no lead is lost, even when email is not set up.
//
// Two ways to write, picked automatically:
//  1. Firebase Admin (preferred) when these are set on the server (Vercel → Settings → Environment
//     Variables). Values come from Firebase console → Project settings → Service accounts →
//     "Generate new private key" (a JSON file):
//       FIREBASE_PROJECT_ID     "project_id"     (remevia-website)
//       FIREBASE_CLIENT_EMAIL   "client_email"
//       FIREBASE_PRIVATE_KEY    "private_key"    (paste as is, including the BEGIN/END lines)
//     Admin writes are not subject to the security rules, so the rules can stay fully closed.
//  2. Otherwise, Firestore's REST API with no key: the security rules (copy in /firestore.rules)
//     allow only adding documents to `enquiries` and `subscribers`, with the expected fields.
//
//   FIREBASE_DISABLED=1 turns saving off (for example in a preview deployment).

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'remevia-website';
const CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL;
// Vercel and .env files often store the key with literal "\n"; turn them back into line breaks.
const PRIVATE_KEY = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

export const firebaseConfigured = process.env.FIREBASE_DISABLED !== '1';
export const firebaseAdminConfigured = Boolean(CLIENT_EMAIL && PRIVATE_KEY);

async function adminApp() {
  const { initializeApp, getApps, cert } = await import('firebase-admin/app');
  return getApps()[0] || initializeApp({
    credential: cert({ projectId: PROJECT_ID, clientEmail: CLIENT_EMAIL, privateKey: PRIVATE_KEY }),
    projectId: PROJECT_ID,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${PROJECT_ID}.firebasestorage.app`,
  });
}

let adminDb;
export async function admin() {
  if (adminDb) return adminDb;
  const { getFirestore } = await import('firebase-admin/firestore');
  adminDb = getFirestore(await adminApp());
  return adminDb;
}

// The Storage bucket that holds the site's documents, images and videos.
export async function bucket() {
  const { getStorage } = await import('firebase-admin/storage');
  return getStorage(await adminApp()).bucket();
}

// Firestore REST wants every field typed; the site only stores strings.
const toFields = (data) => Object.fromEntries(
  Object.entries(data).map(([key, value]) => [key, { stringValue: String(value ?? '') }]),
);
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);

async function saveViaRest(collectionName, data) {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const name = `projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}/${randomId()}`;
  const res = await fetch(`${base}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [{
        update: { name, fields: toFields(data) },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      }],
    }),
  });
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

// Adds one document to a collection with a server `createdAt` time. Returns true when saved,
// false when saving is turned off. Throws if Firestore rejects it.
export async function saveRecord(collectionName, data) {
  if (!firebaseConfigured) return false;
  const clean = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, String(value ?? '')]));
  if (firebaseAdminConfigured) {
    const { FieldValue } = await import('firebase-admin/firestore');
    await (await admin()).collection(collectionName).add({ ...clean, createdAt: FieldValue.serverTimestamp() });
  } else {
    await saveViaRest(collectionName, clean);
  }
  return true;
}
