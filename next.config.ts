import type { NextConfig } from "next";

// The app shows no photos, so the image optimizer is switched off. That removes a whole class of attack.
const nextConfig: NextConfig = { reactStrictMode: true, images: { unoptimized: true } };
export default nextConfig;
