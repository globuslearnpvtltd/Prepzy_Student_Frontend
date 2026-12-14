import { describe, expect, it } from 'vitest';
import {
  contentSecurityPolicy,
  cspOptionsFromEnv,
  CSP_HEADER,
  originOf,
  securityHeaders,
} from './security-headers';

/** The policy split into `directive → sources`. */
function parse(policy: string): Record<string, string[]> {
  return Object.fromEntries(
    policy.split('; ').map((part) => {
      const [name, ...sources] = part.split(' ');
      return [name, sources];
    }),
  );
}

const BASE_ENV = { NEXT_PUBLIC_API_URL: 'https://api.prepzy.ai/', NODE_ENV: 'production' };

describe('originOf', () => {
  it('keeps only the origin of absolute http(s) / ws(s) URLs', () => {
    expect(originOf('https://api.prepzy.ai/v4/x?y=1')).toBe('https://api.prepzy.ai');
    expect(originOf('http://localhost:8000')).toBe('http://localhost:8000');
    expect(originOf('wss://voice.example.com/ws')).toBe('wss://voice.example.com');
    expect(originOf('javascript:alert(1)')).toBeNull();
    expect(originOf('not a url')).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});

describe('contentSecurityPolicy', () => {
  it('locks down objects, base URIs and framing', () => {
    const csp = parse(contentSecurityPolicy(cspOptionsFromEnv(BASE_ENV)));
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['frame-ancestors']).toEqual(["'self'"]);
    expect(csp['default-src']).toEqual(["'self'"]);
  });

  it('allows the API, partner API and the third parties the app loads', () => {
    const csp = parse(
      contentSecurityPolicy(
        cspOptionsFromEnv({ ...BASE_ENV, NEXT_PUBLIC_PARTNER_API_URL: 'https://partners-api.prepzy.ai/x' }),
      ),
    );
    expect(csp['connect-src']).toEqual(
      expect.arrayContaining(['https://api.prepzy.ai', 'https://partners-api.prepzy.ai', 'https://*.amazonaws.com']),
    );
    expect(csp['script-src']).toEqual(
      expect.arrayContaining([
        'https://challenges.cloudflare.com',
        'https://*.razorpay.com',
        'https://www.youtube.com',
        'https://cdnjs.cloudflare.com',
        'https://cdn.jsdelivr.net',
      ]),
    );
    expect(csp['frame-src']).toEqual(
      expect.arrayContaining(['https://www.youtube.com', 'https://*.razorpay.com', 'https://challenges.cloudflare.com']),
    );
    expect(csp['media-src']).toEqual(
      expect.arrayContaining(['https://*.heygen.ai', 'https://res.cloudinary.com', 'https://api.cms.prepzy.ai']),
    );
    expect(csp['img-src']).toEqual(expect.arrayContaining(['https://i.ytimg.com', 'data:', 'blob:']));
    expect(csp['style-src']).toContain('https://fonts.googleapis.com');
    expect(csp['font-src']).toContain('https://fonts.gstatic.com');
    expect(csp['worker-src']).toEqual(["'self'", 'blob:', 'https://cdnjs.cloudflare.com']);
  });

  it('needs unsafe-inline scripts but unsafe-eval only in development', () => {
    const prod = parse(contentSecurityPolicy(cspOptionsFromEnv(BASE_ENV)));
    expect(prod['script-src']).toContain("'unsafe-inline'");
    expect(prod['script-src']).not.toContain("'unsafe-eval'");
    expect(prod['connect-src']).not.toContain('ws:');

    const dev = parse(contentSecurityPolicy(cspOptionsFromEnv({ ...BASE_ENV, NODE_ENV: 'development' })));
    expect(dev['script-src']).toContain("'unsafe-eval'");
    expect(dev['connect-src']).toContain('ws:');
  });

  it('adds analytics hosts only when they are configured', () => {
    const none = contentSecurityPolicy(cspOptionsFromEnv(BASE_ENV));
    expect(none).not.toMatch(/googletagmanager|clarity|posthog|sentry/);

    const csp = parse(
      contentSecurityPolicy(
        cspOptionsFromEnv({
          ...BASE_ENV,
          NEXT_PUBLIC_GA_ID: 'G-1',
          NEXT_PUBLIC_CLARITY_ID: 'abc',
          NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: 'phc_x',
          NEXT_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com',
          NEXT_PUBLIC_SENTRY_DSN: 'https://key@o1.ingest.sentry.io/2',
        }),
      ),
    );
    expect(csp['script-src']).toEqual(
      expect.arrayContaining([
        'https://www.googletagmanager.com',
        'https://www.clarity.ms',
        'https://eu.i.posthog.com',
        'https://eu-assets.i.posthog.com',
      ]),
    );
    expect(csp['connect-src']).toEqual(
      expect.arrayContaining([
        'https://*.google-analytics.com',
        'https://*.clarity.ms',
        'https://eu.i.posthog.com',
        'https://o1.ingest.sentry.io',
      ]),
    );
  });

  it('uses PostHog US cloud without a host, and a custom proxy host as is', () => {
    const us = parse(contentSecurityPolicy({ apiUrls: [], posthogEnabled: true }));
    expect(us['connect-src']).toEqual(expect.arrayContaining(['https://us.i.posthog.com', 'https://us-assets.i.posthog.com']));
    const proxy = parse(contentSecurityPolicy({ apiUrls: [], posthogEnabled: true, posthogHost: 'https://e.prepzy.ai/ph' }));
    expect(proxy['connect-src']).toContain('https://e.prepzy.ai');
    expect(proxy['connect-src']!.join(' ')).not.toContain('assets');
  });

  it('adds extra content sources and a report URI from the environment', () => {
    const csp = parse(
      contentSecurityPolicy(
        cspOptionsFromEnv({
          ...BASE_ENV,
          CSP_EXTRA_SOURCES: 'https://cdn.new.example/x, nonsense ,https://img.other.example',
          CSP_REPORT_URI: 'https://reports.example/csp',
        }),
      ),
    );
    for (const directive of ['img-src', 'media-src', 'connect-src']) {
      expect(csp[directive]).toEqual(expect.arrayContaining(['https://cdn.new.example', 'https://img.other.example']));
      expect(csp[directive]).not.toContain('nonsense');
    }
    expect(csp['report-uri']).toEqual(['https://reports.example/csp']);
  });

  it('ignores a report URI that is not an absolute URL', () => {
    expect(contentSecurityPolicy({ apiUrls: [], reportUri: 'csp' })).not.toContain('report-uri');
  });

  it('never lists a source twice', () => {
    const csp = parse(contentSecurityPolicy(cspOptionsFromEnv({ ...BASE_ENV, CSP_EXTRA_SOURCES: 'https://res.cloudinary.com' })));
    for (const sources of Object.values(csp)) expect(new Set(sources).size).toBe(sources.length);
  });
});

describe('securityHeaders', () => {
  it('sends HSTS (no includeSubDomains) and the policy report-only', () => {
    const headers = Object.fromEntries(securityHeaders(BASE_ENV).map(({ key, value }) => [key, value]));
    expect(headers['Strict-Transport-Security']).toBe('max-age=63072000');
    expect(CSP_HEADER).toBe('Content-Security-Policy-Report-Only');
    expect(headers['Content-Security-Policy-Report-Only']).toContain("object-src 'none'");
    expect(headers['Content-Security-Policy']).toBeUndefined();
    expect(headers['X-Frame-Options']).toBe('SAMEORIGIN');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
  });
});
