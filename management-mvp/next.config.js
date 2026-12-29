/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      { source: '/app', destination: '/', permanent: false },
      { source: '/app/index.html', destination: '/', permanent: false },
      { source: '/index.html', destination: '/', permanent: false },
    ];
  },
  async headers() {
    return [{source: '/:path*', headers: [
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'Referrer-Policy',value:'same-origin'},
      {key:'X-Frame-Options',value:'SAMEORIGIN'},
      {key:'Strict-Transport-Security',value:'max-age=31536000; includeSubDomains'},
      {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=(), payment=(), usb=()'},
      {key:'Cross-Origin-Opener-Policy',value:'same-origin'},
      {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'; manifest-src 'self'; worker-src 'self'"},
      {key:'X-Robots-Tag',value:'noindex, nofollow'}
    ]}];
  },
};
module.exports = config;
