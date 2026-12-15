// Vercel Routing Middleware: HTTP Basic Auth for the private Cold Call Arena.
//
// Runs on Vercel's edge before any static file or vercel.json rewrite is served,
// so the protected HTML never reaches a browser without valid credentials.
//
// Required Vercel environment variables (Project → Settings → Environment Variables):
//   ARENA_USER      username for the arena
//   ARENA_PASSWORD  long random password (never commit it)
// If either is missing the middleware fails closed (503), never open.

export const config = {
  // Every public path that serves arena files, including the vercel.json
  // rewrites (/arena, /vault, /private) that point into /cold-call-arena/.
  matcher: [
    '/cold-call-arena',
    '/cold-call-arena/:path*',
    '/arena',
    '/arena/:path*',
    '/vault',
    '/vault/:path*',
    '/private',
    '/private/:path*',
  ],
};

const REALM = 'VantorX Cold Call Arena';

// Constant-time string comparison so response timing doesn't leak the password.
function safeEqual(a, b) {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  const len = Math.max(x.length, y.length);
  for (let i = 0; i < len; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function unauthorized() {
  return new Response('Authentication required.', {
    status: 401,
    headers: {
      'WWW-Authenticate': `Basic realm="${REALM}", charset="UTF-8"`,
      'Cache-Control': 'no-store',
    },
  });
}

export default function middleware(request) {
  const expectedUser = process.env.ARENA_USER;
  const expectedPass = process.env.ARENA_PASSWORD;

  if (!expectedUser || !expectedPass) {
    return new Response('Arena access is not configured.', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const header = request.headers.get('authorization') || '';
  const [scheme, encoded] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'basic' || !encoded) return unauthorized();

  let decoded = '';
  try {
    decoded = new TextDecoder().decode(
      Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    );
  } catch (_) {
    return unauthorized();
  }

  const sep = decoded.indexOf(':');
  if (sep < 0) return unauthorized();
  const user = decoded.slice(0, sep);
  const pass = decoded.slice(sep + 1);

  // Evaluate both comparisons so timing doesn't reveal which one failed.
  const userOk = safeEqual(user, expectedUser);
  const passOk = safeEqual(pass, expectedPass);
  if (!(userOk && passOk)) return unauthorized();

  // Authorized: return nothing so Vercel continues to the normal file/rewrite.
  return undefined;
}
