// Basic protection for the form routes: same-site browsers only, and a cap on how often one address
// can submit, because the enquiry route sends email. The count lives in server memory, so it is a
// speed bump per running server, not an exact global limit.

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;
const hits = new Map(); // "route:ip" -> times of recent requests

// Returns null when the request may continue, otherwise { status, error }.
export function blocked(request, route) {
  const origin = request.headers.get('origin');
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch { /* "null" or malformed */ }
    if (host !== request.headers.get('host')) return { status: 403, error: 'Not allowed.' };
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const key = `${route}:${ip}`;
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (now - times[times.length - 1] > WINDOW_MS) hits.delete(k);
  }
  const recent = (hits.get(key) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    console.warn(`[${route}] too many requests from one address`);
    return { status: 429, error: 'Too many requests. Please try again in a few minutes.' };
  }
  hits.set(key, [...recent, now]);
  return null;
}
