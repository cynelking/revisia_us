/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['mammoth'],
  poweredByHeader: false,
  reactStrictMode: true,
  // Anciennes adresses fusionnées dans les 5 destinations.
  async redirects() {
    return [
      { source: '/workspace', destination: '/organize', permanent: true },
      { source: '/features', destination: '/pricing', permanent: true }
    ];
  }
};

module.exports = nextConfig;
