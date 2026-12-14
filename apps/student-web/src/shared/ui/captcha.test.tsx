import { act, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captchaField, isCaptchaFailure } from '@/shared/lib/captcha';
import { disableCaptcha, enableCaptcha } from '@/test/captcha';
import { CaptchaController, TURNSTILE_SCRIPT_URL, useCaptcha, type TurnstileOptions } from './captcha';

afterEach(() => {
  disableCaptcha();
  vi.useRealTimers();
  document.head.querySelectorAll('script[src*="turnstile"]').forEach((s) => s.remove());
});

/** A fake Turnstile whose callbacks the test fires by hand. */
function manualTurnstile() {
  const options: TurnstileOptions[] = [];
  const api = {
    render: vi.fn((_el: HTMLElement, o: TurnstileOptions) => {
      options.push(o);
      return 'w1';
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  window.turnstile = api;
  return { api, options };
}

const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

function Harness() {
  const captcha = useCaptcha();
  const [token, setToken] = useState('');
  return (
    <div>
      <p>{captcha.enabled ? 'on' : 'off'}</p>
      {captcha.widget}
      <button type="button" onClick={async () => setToken(String(await captcha.token()))}>
        Get
      </button>
      <button type="button" onClick={captcha.reset}>
        Reset
      </button>
      <output>{token}</output>
    </div>
  );
}

describe('captchaField', () => {
  it('adds captcha_token only when there is a token', () => {
    expect(captchaField(undefined)).toEqual({});
    expect(captchaField('abc')).toEqual({ captcha_token: 'abc' });
  });
});

describe('useCaptcha', () => {
  it('does nothing without a site key', async () => {
    render(<Harness />);
    expect(screen.getByText('off')).toBeInTheDocument();
    expect(screen.queryByTestId('captcha')).not.toBeInTheDocument();
    act(() => screen.getByRole('button', { name: 'Get' }).click());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('undefined'));
    expect(document.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)).toBeNull();
  });

  it('renders the widget (managed, interaction-only) and hands out its token', async () => {
    const { api } = enableCaptcha();
    render(<Harness />);
    expect(screen.getByText('on')).toBeInTheDocument();
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    expect(api.render.mock.calls[0]![1]).toMatchObject({
      sitekey: 'test-site-key',
      appearance: 'interaction-only',
      'refresh-expired': 'auto',
    });
    act(() => screen.getByRole('button', { name: 'Get' }).click());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('captcha-token-1'));

    act(() => screen.getByRole('button', { name: 'Reset' }).click());
    expect(api.reset).toHaveBeenCalledWith('widget-1');
    act(() => screen.getByRole('button', { name: 'Get' }).click());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('captcha-token-2'));
  });

  it('removes the widget when it unmounts', async () => {
    const { api } = enableCaptcha();
    const view = render(<Harness />);
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    view.unmount();
    expect(api.remove).toHaveBeenCalledWith('widget-1');
  });
});

describe('CaptchaController', () => {
  it('waits for the next token when none is ready, and uses each token once', async () => {
    const { options } = manualTurnstile();
    const controller = new CaptchaController('key');
    controller.attach(document.createElement('div'));
    await flush();
    const pending = controller.token();
    options[0]!.callback('t1');
    await expect(pending).resolves.toBe('t1');

    options[0]!.callback('t2');
    await expect(controller.token()).resolves.toBe('t2');
    // t2 was used: the next request waits again.
    const next = controller.token();
    options[0]!['expired-callback']();
    options[0]!.callback('t3');
    await expect(next).resolves.toBe('t3');
  });

  it('fails waiting requests with CAPTCHA_FAILED when the widget errors, until it recovers', async () => {
    const { options, api } = manualTurnstile();
    const controller = new CaptchaController('key');
    controller.attach(document.createElement('div'));
    await flush();
    const pending = controller.token();
    options[0]!['error-callback']();
    const error = await pending.catch((e: unknown) => e);
    expect(isCaptchaFailure(error)).toBe(true);
    expect((error as Error).message).toBe('Please complete the security check and try again.');
    await expect(controller.token()).rejects.toMatchObject({ code: 'CAPTCHA_FAILED', status: 403 });

    controller.reset();
    expect(api.reset).toHaveBeenCalledWith('w1');
    options[0]!.callback('t9');
    await expect(controller.token()).resolves.toBe('t9');
  });

  it('gives up after a minute without a token', async () => {
    manualTurnstile();
    vi.useFakeTimers();
    const controller = new CaptchaController('key');
    controller.attach(document.createElement('div'));
    await vi.advanceTimersByTimeAsync(0);
    const pending = controller.token().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(isCaptchaFailure(await pending)).toBe(true);
  });

  it('does not render into a container that was detached before the script loaded', async () => {
    const { api } = manualTurnstile();
    const controller = new CaptchaController('key');
    const detach = controller.attach(document.createElement('div'));
    detach();
    await flush();
    expect(api.render).not.toHaveBeenCalled();
  });
});

describe('loadTurnstile', () => {
  it('adds the script once and fails requests when it cannot load', async () => {
    vi.resetModules();
    const { loadTurnstile } = await import('./captcha');
    const first = loadTurnstile();
    const second = loadTurnstile();
    const scripts = document.head.querySelectorAll(`script[src="${TURNSTILE_SCRIPT_URL}"]`);
    expect(scripts).toHaveLength(1);
    scripts[0]!.dispatchEvent(new Event('error'));
    await expect(first).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' });
    await expect(second).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' });
    expect(document.head.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)).toBeNull();

    // A later widget tries again.
    const retry = loadTurnstile();
    const script = document.head.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)!;
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    window.turnstile = api;
    script.dispatchEvent(new Event('load'));
    await expect(retry).resolves.toBe(api);
  });

  it('a widget whose script failed rejects token requests', async () => {
    vi.resetModules();
    const { CaptchaController: Fresh } = await import('./captcha');
    const controller = new Fresh('key');
    controller.attach(document.createElement('div'));
    document.head.querySelector(`script[src="${TURNSTILE_SCRIPT_URL}"]`)!.dispatchEvent(new Event('error'));
    await flush();
    await expect(controller.token()).rejects.toMatchObject({ code: 'CAPTCHA_FAILED' });
  });
});
