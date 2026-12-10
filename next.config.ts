import type { NextConfig } from "next";

const development = process.env.NODE_ENV !== "production";
const policy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  `connect-src 'self'${development ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [{ source: "/about", destination: "/work", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: policy },
        ],
      },
      {
        source: "/Aman-Meenia-Resume.pdf",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          // Excalidraw registers a pinned CDN fallback alongside the local font files.
          {
            key: "Content-Security-Policy",
            value: `${policy}; font-src 'self' https://esm.sh/@excalidraw/excalidraw@0.18.1/dist/prod/fonts/`,
          },
        ],
      }
    ];
  },
};

export default config;
