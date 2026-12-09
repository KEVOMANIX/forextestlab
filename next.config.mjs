const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * Every build gets its own version: the release number from package.json
 * plus the commit, e.g. "1.1.0+a1b2c3d". Open app tabs compare it with
 * /api/version to notice a deploy; with the bare "1.0.0" they never could.
 */
function gitCommit() {
  try {
    return execSync("git rev-parse --short=7 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "local";
  }
}
const releaseVersion = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;
const buildCommit = process.env.BUILD_COMMIT || gitCommit();
const buildVersion = process.env.NEXT_PUBLIC_BUILD_VERSION || `${releaseVersion}+${buildCommit}`;
const builtAt = new Date().toISOString();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Deploys build into the folder the running server is not using
  // (scripts/deploy.sh alternates .next-a and .next-b), so a build never
  // pulls files out from under live requests.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  generateBuildId: () => buildVersion,
  reactStrictMode: true,
  poweredByHeader: false,
  // Pine engine ships TypeScript source; the chart runs it in a browser worker.
  transpilePackages: ["@nullarch/resin"],
  env: {
    NEXT_PUBLIC_BUILD_VERSION: buildVersion,
    NEXT_PUBLIC_RELEASE_VERSION: releaseVersion,
    NEXT_PUBLIC_BUILD_COMMIT: buildCommit,
    NEXT_PUBLIC_BUILT_AT: builtAt,
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return [
      { source: "/how-it-works", destination: "/features#workflow", permanent: true },
      { source: "/waitlist", destination: "/sign-up", permanent: true },
      { source: "/about", destination: "/features", permanent: true },
      { source: "/login", destination: "/sign-in", permanent: true },
      { source: "/signin", destination: "/sign-in", permanent: true },
      { source: "/signup", destination: "/sign-up", permanent: true },
      { source: "/register", destination: "/sign-up", permanent: true },
      { source: "/blog", destination: "/learn", permanent: true },
      { source: "/blog/:path*", destination: "/learn", permanent: true },
      { source: "/favicon.ico", destination: "/icons/favicon-48.png", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // API responses should never be cached by shared caches.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          ...securityHeaders,
        ],
      },
      {
        // Calendar releases are public and import-driven. This rule follows
        // the generic API rule so its cache policy wins for this one endpoint.
        source: "/api/calendar/events",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
          },
          ...securityHeaders,
        ],
      },
      {
        // App HTML contains account entitlements and must always point at the
        // JavaScript chunks from the currently deployed build.
        source: "/app/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, no-cache, max-age=0, must-revalidate",
          },
          { key: "CDN-Cache-Control", value: "no-store" },
          ...securityHeaders,
        ],
      },
    ];
  },
};

export default nextConfig;
