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

// The admin workspace reads and uploads directly to R2 with presigned URLs.
function r2Origins() {
  const { R2_ENDPOINT, R2_ACCOUNT_ID, R2_BUCKET_NAME } = process.env;
  const endpoint = R2_ENDPOINT?.trim() || (R2_ACCOUNT_ID ? `https://${R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com` : "");
  if (!endpoint) return "";
  const { protocol, host } = new URL(endpoint);
  // The S3 client uses virtual-hosted URLs, and falls back to path-style for bucket names with dots.
  return [`${protocol}//${host}`, R2_BUCKET_NAME ? `${protocol}//${R2_BUCKET_NAME.trim()}.${host}` : ""].filter(Boolean).join(" ");
}
const adminPolicy = policy.replace(/connect-src ([^;]+)/, (directive) => `${directive} ${r2Origins()}`.trimEnd());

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
            value: `${adminPolicy}; font-src 'self' https://esm.sh/@excalidraw/excalidraw@0.18.1/dist/prod/fonts/`,
          },
        ],
      }
    ];
  },
};

export default config;
