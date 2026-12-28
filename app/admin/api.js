// Calls to /api/admin/... from the admin screens. Each throws an Error with a readable message.

async function call(url, options) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', ...options });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

export const post = (action, body = {}) => call(`/api/admin/${action}`, {
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const PIECE = 3 * 1024 * 1024; // must match app/api/admin/[action]/route.js

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

// Sends a file in pieces. purpose: document | image | video. Resolves to { id, file, name, size }.
export async function uploadFile(file, purpose, { slug = '', onProgress } = {}) {
  const id = newId();
  const pieces = Math.max(1, Math.ceil(file.size / PIECE));
  let last;
  for (let piece = 0; piece < pieces; piece += 1) {
    onProgress?.(Math.round((piece / pieces) * 100));
    const query = new URLSearchParams({ for: purpose, id, slug, name: file.name, piece, pieces });
    last = await call(`/api/admin/upload?${query}`, { body: file.slice(piece * PIECE, (piece + 1) * PIECE) });
  }
  onProgress?.(100);
  return { id, file: last.file, name: last.name, size: file.size };
}

// Large photos are made smaller before upload, so pages stay fast.
export async function smallerImage(file, max = 2000) {
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.88); });
    if (blob?.type === 'image/webp' && blob.size < file.size) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '.webp'), { type: 'image/webp' });
    }
  } catch { /* not readable here: send it as it is */ }
  return file;
}
