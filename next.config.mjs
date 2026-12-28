const dev = process.env.NODE_ENV === 'development';
const FILES = 'https://firebasestorage.googleapis.com';

// What the pages may load, and from where. Add a host here before using a new outside service.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, // Next.js puts inline scripts in the page
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: ${FILES}`,
  `media-src 'self' ${FILES}`,
  `connect-src 'self' ${FILES}${dev ? ' ws:' : ''}`,
  "frame-src 'self' https://www.google.com", // the admin's page preview; map on the contact page
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
];

// Short addresses that used to show a second copy of a product page.
const PRODUCT_SLUGS = ['tltreat', 'curtect-crd', 'eksit-crd', 'tlegg', 'tlrepeal', 'tl-healer'];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }];
  },
  async redirects() {
    return [
      ...PRODUCT_SLUGS.map((slug) => ({ source: `/${slug}`, destination: `/products/${slug}`, permanent: true })),
      { source: '/eksit', destination: '/products/eksit-crd', permanent: true },
      { source: '/products/eksit', destination: '/products/eksit-crd', permanent: true },
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/products.html', destination: '/products', permanent: true },
      { source: '/tltreat.html', destination: '/products/tltreat', permanent: true },
      { source: '/curtect-crd.html', destination: '/products/curtect-crd', permanent: true },
      { source: '/tlegg.html', destination: '/products/tlegg', permanent: true },
      { source: '/tlrepeal.html', destination: '/products/tlrepeal', permanent: true },
      { source: '/tl-healer.html', destination: '/products/tl-healer', permanent: true },
      { source: '/science.html', destination: '/science', permanent: true },
      { source: '/about.html', destination: '/about', permanent: true },
      { source: '/contact.html', destination: '/contact', permanent: true },
    ];
  },
};

export default nextConfig;
