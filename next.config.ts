import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Bundled once by the Workers build instead of once per Next.js server layer (it was included twice)
  serverExternalPackages: ["nodemailer", "@supabase/supabase-js"],
  // Onboarding sends a photo plus an ID and a CV (5 MB each at most)
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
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
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
