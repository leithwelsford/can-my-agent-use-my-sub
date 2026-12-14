import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Fully static site: `npm run build` writes everything to out/.
  output: 'export',
  // Emit foo/index.html so every static host resolves deep links the same way.
  trailingSlash: true,
  images: { unoptimized: true },
  // Native binary used only at build time for OG images.
  serverExternalPackages: ['@resvg/resvg-js'],
  poweredByHeader: false,
};

export default nextConfig;
