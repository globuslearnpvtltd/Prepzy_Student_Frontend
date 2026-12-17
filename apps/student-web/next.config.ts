import path from 'node:path';
import type { NextConfig } from 'next';
import { legacyLearnRedirects } from './src/shared/config/legacy-learn-redirects';
import { legacyPortalRedirects } from './src/shared/config/legacy-portal-redirects';
import { legacyProfileRedirects } from './src/shared/config/legacy-profile-redirects';
import { legacyPlanRedirects } from './src/shared/config/legacy-plan-redirects';
import { legacySolverRedirects } from './src/shared/config/legacy-solver-redirects';
import { legacySyllabusRedirects } from './src/shared/config/legacy-syllabus-redirects';
import { legacyTestRedirects } from './src/shared/config/legacy-test-redirects';
import { REMOTE_IMAGE_PATTERNS, securityHeaders } from './src/shared/config/security-headers';

const nextConfig: NextConfig = {
  // Test builds (Playwright) use their own folder so they never overwrite a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Docker images (NEXT_OUTPUT=standalone, set by the Dockerfile): a self-contained server in .next/standalone, traced
  // from the repo root so the design-system package is included. Normal builds (`next start`) are unchanged.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? { output: 'standalone' as const, outputFileTracingRoot: path.join(__dirname, '../..') }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  // The design system ships TypeScript source; Next compiles it with the app.
  transpilePackages: ['@prepzy/design-system'],
  experimental: {
    // Not the design system: Next's barrel cache in `next dev` goes stale when it gains new exports
    // ("X is not exported from __barrel_optimize__"). It's a small local package; tree-shaking covers it.
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: REMOTE_IMAGE_PATTERNS.map((pattern) => ({ ...pattern })),
  },
  // Old test player / result and plan / checkout URLs keep working (see legacy-*-redirects.ts).
  async redirects() {
    return [...legacyTestRedirects, ...legacyLearnRedirects, ...legacyPlanRedirects, ...legacySolverRedirects, ...legacySyllabusRedirects, ...legacyPortalRedirects, ...legacyProfileRedirects];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        // nosniff, referrer, frame options, permissions, HSTS and the (report-only) Content Security Policy.
        headers: securityHeaders(process.env),
      },
    ];
  },
};

export default nextConfig;
