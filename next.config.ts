import type { NextConfig } from "next";

// Inline script and style stay allowed because Next writes both into the page
// and the pages are static. Everything else is same origin only. Wiring a
// backend later needs its origin added to connect-src.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Keeps the app out of search results until search setup is decided.
  { key: "X-Robots-Tag", value: "noindex" },
];

const nextConfig: NextConfig = {
  // Next 16 auto-generates AGENTS.md / CLAUDE.md project rule files on
  // every dev/build run. This repo's agent guidance lives in .pipeline/
  // and the user's own global CLAUDE.md, so turn the generator off rather
  // than committing a duplicate, drifting copy.
  agentRules: false,
  output: "standalone",
  poweredByHeader: false,
  // No page resizes images, and the Dockerfile removes the library that would.
  images: { unoptimized: true },
  // Fixes the backend settings at build time. A missing one would otherwise be
  // read from the running container by server code only, and sign in would turn
  // on there while the browser had no backend.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  },
  // Production only: the dev server needs eval, which this policy blocks.
  async headers() {
    if (process.env.NODE_ENV !== "production") return [];
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
