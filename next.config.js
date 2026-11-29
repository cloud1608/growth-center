/** @type {import('next').NextConfig} */
const security = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];
module.exports = {
  reactStrictMode: true, poweredByHeader: false,
  experimental: { outputFileTracingIncludes: { '/api/**/*': ['./data/**/*'] } },
  async headers() { return [{ source: '/:path*', headers: security }]; },
};
