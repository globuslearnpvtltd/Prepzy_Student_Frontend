'use client';

import { cx } from '@prepzy/design-system';
import { useCallback, useEffect, useMemo, useRef, type ReactElement } from 'react';
import { env } from '@/shared/config/env';
import { captchaError } from '@/shared/lib/captcha';

/**
 * Cloudflare Turnstile in front of the OTP-sending routes (student login / sign-up / resend and the parents, schools
 * and partners portals' OTP sends). With `NEXT_PUBLIC_TURNSTILE_SITE_KEY` unset nothing renders and no token is sent.
 *
 * Use:
 *   const captcha = useCaptcha();
 *   mutationFn: async (phone) => api.send(phone, await captcha.token()),   // undefined when captcha is off
 *   onSettled: captcha.reset,                                              // tokens are single-use
 *   …{captcha.widget} just above the submit button.
 *
 * The widget runs in managed mode with `appearance: 'interaction-only'`: most visitors never see it (a token is made in
 * the background); it only shows a small box when Cloudflare wants a click.
 */

export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** How long a request waits for the widget's token (a visible challenge needs the student's click). */
const TOKEN_TIMEOUT_MS = 60_000;

export interface TurnstileOptions {
  sitekey: string;
  callback: (token: string) => void;
  'error-callback': () => void;
  'expired-callback': () => void;
  appearance: 'always' | 'execute' | 'interaction-only';
  size: 'normal' | 'compact' | 'flexible';
  'refresh-expired': 'auto' | 'manual' | 'never';
  retry: 'auto' | 'never';
}

export interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileOptions) => string | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Loads Turnstile's script once (lazily, on the first widget). */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (typeof window === 'undefined') return Promise.reject(captchaError());
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(captchaError()));
    script.onerror = () => {
      // Blocked or offline: the next widget tries again.
      scriptPromise = null;
      script.remove();
      reject(captchaError());
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

type Waiter = { resolve: (token: string) => void; reject: (error: unknown) => void; timer: ReturnType<typeof setTimeout> };

/** One widget's state (plain class so the token hand-over is easy to follow and test). */
export class CaptchaController {
  private widgetId: string | null = null;
  private api: TurnstileApi | null = null;
  private current: string | null = null;
  private waiters: Waiter[] = [];
  private failed = false;

  constructor(private readonly siteKey: string) {}

  /** Renders the widget into `container`; returns the clean-up. */
  attach(container: HTMLElement): () => void {
    let detached = false;
    loadTurnstile().then(
      (api) => {
        if (detached) return;
        this.api = api;
        this.failed = false;
        this.widgetId =
          api.render(container, {
            sitekey: this.siteKey,
            callback: (token) => this.receive(token),
            'error-callback': () => this.fail(),
            'expired-callback': () => {
              this.current = null;
            },
            appearance: 'interaction-only',
            size: 'flexible',
            'refresh-expired': 'auto',
            retry: 'auto',
          }) ?? null;
      },
      () => {
        if (!detached) this.fail();
      },
    );
    return () => {
      detached = true;
      if (this.api && this.widgetId) this.api.remove(this.widgetId);
      this.widgetId = null;
      this.current = null;
    };
  }

  /** A fresh token for one request: the one ready now, else the next one the widget makes. */
  token(): Promise<string> {
    if (this.current) {
      const token = this.current;
      this.current = null;
      return Promise.resolve(token);
    }
    if (this.failed) return Promise.reject(captchaError());
    return new Promise<string>((resolve, reject) => {
      const waiter: Waiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          reject(captchaError());
        }, TOKEN_TIMEOUT_MS),
      };
      this.waiters.push(waiter);
    });
  }

  /** After every request (tokens are single-use): drops the old token and asks for a new one. */
  reset(): void {
    this.current = null;
    this.failed = false;
    if (this.api && this.widgetId) this.api.reset(this.widgetId);
  }

  private receive(token: string) {
    this.failed = false;
    const waiter = this.waiters.shift();
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.resolve(token);
    } else {
      this.current = token;
    }
  }

  private fail() {
    this.failed = true;
    this.current = null;
    const waiting = this.waiters;
    this.waiters = [];
    for (const waiter of waiting) {
      clearTimeout(waiter.timer);
      waiter.reject(captchaError());
    }
  }
}

export interface Captcha {
  /** False when no site key is configured: no widget, `token()` resolves undefined. */
  enabled: boolean;
  /** The widget (null when off). Put it just above the submit button. */
  widget: ReactElement | null;
  /** The token for the next request (undefined when off). Rejects with a 403 CAPTCHA_FAILED ApiError. */
  token: () => Promise<string | undefined>;
  /** Call after each request that used a token, and after a 403 CAPTCHA_FAILED. */
  reset: () => void;
}

export function useCaptcha({ className }: { className?: string } = {}): Captcha {
  const siteKey = env.turnstileSiteKey;
  const controller = useMemo(() => (siteKey ? new CaptchaController(siteKey) : null), [siteKey]);
  const token = useCallback(async () => (controller ? controller.token() : undefined), [controller]);
  const reset = useCallback(() => controller?.reset(), [controller]);
  const widget = controller ? <CaptchaWidget controller={controller} className={className} /> : null;
  return { enabled: !!controller, widget, token, reset };
}

function CaptchaWidget({ controller, className }: { controller: CaptchaController; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    return controller.attach(box.current);
  }, [controller]);
  // Turnstile keeps the box empty (zero height) unless it needs the student's click.
  return <div ref={box} data-testid="captcha" className={cx('w-full max-w-full overflow-hidden', className)} />;
}
