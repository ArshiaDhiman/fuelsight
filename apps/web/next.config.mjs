/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Compile the shared TS package from source instead of requiring a prebuild.
  transpilePackages: ['@fuelsight/shared'],
};

export default nextConfig;
