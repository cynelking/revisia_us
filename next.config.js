/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['mammoth'],
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      { source: '/workspace', destination: '/organiser', permanent: true },
      { source: '/features', destination: '/pricing#catalogue', permanent: true }
    ];
  }
};

module.exports = nextConfig;
