import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  cacheComponents: false,
  partialPrefetching: false,
  output: 'export',
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
