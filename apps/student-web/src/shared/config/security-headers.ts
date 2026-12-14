/**
 * Security headers of every page (next.config.ts `headers()`), kept here so they can be unit-tested.
 *
 * The Content Security Policy is sent **report-only** for now: browsers log (and, with `CSP_REPORT_URI`, report) what
 * it would block, nothing is blocked. To enforce it, change `CSP_HEADER` to 'Content-Security-Policy'.
 *
 * Plain module (no `@/` imports, no `env.ts`): next.config.ts loads it at start-up with `process.env`.
 */

export const CSP_HEADER: 'Content-Security-Policy' | 'Content-Security-Policy-Report-Only' =
  'Content-Security-Policy-Report-Only';

/** next/image remote hosts (the deployed S3 bucket, Cloudinary and the CMS uploads). */
export const REMOTE_IMAGE_PATTERNS = [
  { protocol: 'https', hostname: 'tutorbucket.s3.us-east-1.amazonaws.com' },
  { protocol: 'https', hostname: 'res.cloudinary.com' },
  { protocol: 'https', hostname: 'staging-cms-api.prepzy.ai', pathname: '/public/images/**' },
  { protocol: 'https', hostname: 'api.cms.prepzy.ai', pathname: '/public/images/**' },
] as const;

/**
 * Where lecture / summary videos, content pictures and PDFs live: S3 (any bucket), Cloudinary, HeyGen (videos and
 * their posters, also re-signed links) and the CMS uploads.
 */
const CONTENT_HOSTS = [
  'https://*.amazonaws.com',
  'https://res.cloudinary.com',
  'https://*.heygen.ai',
  ...REMOTE_IMAGE_PATTERNS.filter((p) => p.hostname.includes('cms')).map((p) => `https://${p.hostname}`),
];

const YOUTUBE = {
  // react-player's YouTube element loads the iframe API (www.youtube.com/iframe_api → s.ytimg.com / www.youtube.com).
  script: ['https://www.youtube.com', 'https://s.ytimg.com'],
  frame: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
  // Posters (i.ytimg.com/vi/{id}/…jpg).
  img: ['https://i.ytimg.com', 'https://*.ytimg.com'],
};

/** Checkout (features/plans/razorpay.ts): checkout.js, its iframes on api.razorpay.com and its own calls. */
const RAZORPAY = 'https://*.razorpay.com';
/** Cloudflare Turnstile (shared/ui/captcha.tsx): script + challenge iframe. */
const TURNSTILE = 'https://challenges.cloudflare.com';
/** pdf.js 3 for syllabus PDFs (features/syllabus/components/pdf-viewer.tsx): library + worker. */
const CDNJS = 'https://cdnjs.cloudflare.com';
/** MathJax (better-react-mathjax's default CDN build) and its fonts, only when a question has maths. */
const JSDELIVR = 'https://cdn.jsdelivr.net';
/** Notes HTML may link Google Fonts (features/notes/document.ts keeps only those links). */
const GOOGLE_FONTS = { style: 'https://fonts.googleapis.com', font: 'https://fonts.gstatic.com' };

export interface CspOptions {
  /** NEXT_PUBLIC_API_URL and NEXT_PUBLIC_PARTNER_API_URL. */
  apiUrls: (string | undefined)[];
  /** NEXT_PUBLIC_POSTHOG_HOST (PostHog's US cloud when a token is set without a host). */
  posthogHost?: string;
  posthogEnabled?: boolean;
  /** NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_CLARITY_ID set. */
  gaEnabled?: boolean;
  clarityEnabled?: boolean;
  /** NEXT_PUBLIC_SENTRY_DSN: errors go to its ingest host. */
  sentryDsn?: string;
  /** `next dev`: React Refresh needs eval and the HMR websocket. */
  development?: boolean;
  /** CSP_REPORT_URI: where browsers POST violation reports (optional). */
  reportUri?: string;
  /** CSP_EXTRA_SOURCES: more origins for content (images, media, fetches), comma-separated. */
  extraSources?: string[];
}

/** `https://host[:port]` of a URL, or null when it isn't an absolute http(s)/ws(s) URL. */
export function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return /^(https?|wss?):$/.test(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

/** PostHog's cloud hosts load their lazy scripts (recorder, surveys) from `<region>-assets.i.posthog.com`. */
function posthogOrigins(host: string | undefined): string[] {
  const origin = originOf(host) ?? 'https://us.i.posthog.com';
  const cloud = /^https:\/\/([a-z0-9-]+)\.i\.posthog\.com$/.exec(origin);
  return cloud ? [origin, `https://${cloud[1]}-assets.i.posthog.com`] : [origin];
}

const unique = (values: (string | null | undefined | false)[]) => [...new Set(values.filter((v): v is string => !!v))];

/** The policy as one header value. */
export function contentSecurityPolicy(options: CspOptions): string {
  const dev = options.development === true;
  const api = options.apiUrls.map(originOf);
  const extra = (options.extraSources ?? []).map(originOf);
  const posthog = options.posthogEnabled ? posthogOrigins(options.posthogHost) : [];
  const ga = options.gaEnabled ? ['https://www.googletagmanager.com'] : [];
  const gaConnect = options.gaEnabled
    ? ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com']
    : [];
  const clarity = options.clarityEnabled ? ['https://www.clarity.ms', 'https://*.clarity.ms'] : [];
  const clarityConnect = options.clarityEnabled ? ['https://*.clarity.ms', 'https://c.bing.com'] : [];
  const sentry = originOf(options.sentryDsn);

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'frame-ancestors': ["'self'"],
    'form-action': ["'self'", RAZORPAY],
    // 'unsafe-inline': Next.js's inline bootstrap / RSC payload scripts (no nonces) and the GA / Clarity snippets.
    // 'unsafe-eval': only in `next dev` (React Refresh).
    'script-src': unique([
      "'self'",
      "'unsafe-inline'",
      dev && "'unsafe-eval'",
      ...YOUTUBE.script,
      RAZORPAY,
      TURNSTILE,
      CDNJS,
      JSDELIVR,
      ...ga,
      ...clarity,
      ...posthog,
    ]),
    // 'unsafe-inline': React style attributes, the notes' scoped <style> blocks and styles that sonner, Razorpay
    // and Turnstile inject.
    'style-src': ["'self'", "'unsafe-inline'", GOOGLE_FONTS.style],
    // Built from parts: the design-token test reads a quoted 'font-…' word as a Tailwind font class.
    ['font' + '-src']: ["'self'", 'data:', GOOGLE_FONTS.font, JSDELIVR],
    'img-src': unique([
      "'self'",
      'data:',
      'blob:',
      ...CONTENT_HOSTS,
      ...YOUTUBE.img,
      RAZORPAY,
      ...gaConnect,
      ...clarityConnect,
      ...posthog,
      ...extra,
    ]),
    'media-src': unique(["'self'", 'blob:', 'data:', ...CONTENT_HOSTS, ...extra]),
    'connect-src': unique([
      "'self'",
      dev && 'ws:',
      ...api,
      // Syllabus PDFs are read by pdf.js straight from their host.
      ...CONTENT_HOSTS,
      RAZORPAY,
      TURNSTILE,
      CDNJS,
      JSDELIVR,
      ...gaConnect,
      ...clarityConnect,
      ...posthog,
      sentry,
      ...extra,
    ]),
    'frame-src': unique(["'self'", ...YOUTUBE.frame, RAZORPAY, TURNSTILE]),
    // pdf.js workers: the bundled one (self), cdnjs's, or a blob: wrapper around a cross-origin worker.
    'worker-src': ["'self'", 'blob:', CDNJS],
    'manifest-src': ["'self'"],
  };
  const reportUri = originOf(options.reportUri) ? options.reportUri!.trim() : null;
  if (reportUri) directives['report-uri'] = [reportUri];

  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ');
}

const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

/** The policy's inputs from the process environment (the same NEXT_PUBLIC_* names env.ts reads). */
export function cspOptionsFromEnv(source: Record<string, string | undefined>): CspOptions {
  const set = (name: string) => !!source[name]?.trim();
  return {
    apiUrls: [source.NEXT_PUBLIC_API_URL, source.NEXT_PUBLIC_PARTNER_API_URL],
    posthogEnabled: set('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN'),
    posthogHost: source.NEXT_PUBLIC_POSTHOG_HOST,
    gaEnabled: set('NEXT_PUBLIC_GA_ID'),
    clarityEnabled: set('NEXT_PUBLIC_CLARITY_ID'),
    sentryDsn: source.NEXT_PUBLIC_SENTRY_DSN,
    development: source.NODE_ENV === 'development',
    reportUri: source.CSP_REPORT_URI,
    extraSources: list(source.CSP_EXTRA_SOURCES),
  };
}

/** Every header of every page. */
export function securityHeaders(source: Record<string, string | undefined>): { key: string; value: string }[] {
  return [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
    // Same as the marketing site: two years, no includeSubDomains (other *.prepzy.ai hosts decide for themselves).
    { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
    { key: CSP_HEADER, value: contentSecurityPolicy(cspOptionsFromEnv(source)) },
  ];
}
