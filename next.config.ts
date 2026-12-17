import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // KYC photos are compressed on-device (~200 KB), but allow headroom for originals
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Compression is left to the hosting edge / reverse proxy (Vercel, nginx, Cloudflare).
  compress: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
