/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // instrumentation.ts is opt-in on Next 14.x (default-on from 15).
    instrumentationHook: true,
  },
};

export default nextConfig;
