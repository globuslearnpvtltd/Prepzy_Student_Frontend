import { vi } from 'vitest';
import { env } from '@/shared/config/env';
import type { TurnstileApi, TurnstileOptions } from '@/shared/ui/captcha';

/**
 * Turns captcha on for one test: a site key plus a fake `window.turnstile` whose widgets hand out
 * `captcha-token-1`, `captcha-token-2`, … (one on render, a new one on every reset). Call `disableCaptcha` afterwards.
 */
export function enableCaptcha({ failing = false }: { failing?: boolean } = {}) {
  (env as { turnstileSiteKey?: string }).turnstileSiteKey = 'test-site-key';
  let issued = 0;
  const widgets = new Map<string, TurnstileOptions>();
  const issue = (id: string) =>
    setTimeout(() => {
      const widget = widgets.get(id);
      if (!widget) return;
      if (failing) widget['error-callback']();
      else widget.callback(`captcha-token-${++issued}`);
    }, 0);
  const api = {
    render: vi.fn((_container: HTMLElement, options: TurnstileOptions) => {
      const id = `widget-${widgets.size + 1}`;
      widgets.set(id, options);
      issue(id);
      return id;
    }),
    reset: vi.fn((id: string) => {
      issue(id);
    }),
    remove: vi.fn((id: string) => {
      widgets.delete(id);
    }),
  } satisfies TurnstileApi;
  window.turnstile = api;
  return { api, widgets };
}

export function disableCaptcha() {
  (env as { turnstileSiteKey?: string }).turnstileSiteKey = undefined;
  delete window.turnstile;
}
