import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { notify } from '@/shared/ui/toast';
import { disableCaptcha, enableCaptcha } from '@/test/captcha';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { navigation } from '@/test/setup';
import { useOnboardingStore } from '../onboarding-store';
import { LoginForm } from './login-form';
import { OtpForm } from './otp-form';
import { SignupForm } from './signup-form';

vi.mock('@/shared/ui/toast', () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }));

const CAPTCHA_FAILED = {
  success: false,
  message: 'Please complete the security check and try again.',
  code: 'CAPTCHA_FAILED',
  data: null,
};

beforeEach(() => {
  useOnboardingStore.getState().reset();
  navigation.searchParams = new URLSearchParams();
});
afterEach(disableCaptcha);

async function sendLogin() {
  await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
  await userEvent.click(screen.getAllByRole('button', { name: 'Send OTP' })[0]!);
}

describe('login with captcha on', () => {
  it('renders the widget and sends its token as captcha_token', async () => {
    const { api } = enableCaptcha();
    let body: unknown;
    server.use(
      http.post(`${API}/api/v4/auth/login-otp`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, message: 'OTP sent', data: null });
      }),
    );
    renderWithProviders(<LoginForm />);
    expect(screen.getByTestId('captcha')).toBeInTheDocument();
    await sendLogin();
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(body).toEqual({ phone: '+919876543210', fingerprint: 'test-device', captcha_token: 'captcha-token-1' });
    // Tokens are single-use: the widget is reset after the request.
    expect(api.reset).toHaveBeenCalledWith('widget-1');
  });

  it('shows 403 CAPTCHA_FAILED inline and retries with a fresh token', async () => {
    const { api } = enableCaptcha();
    const tokens: unknown[] = [];
    server.use(
      http.post(`${API}/api/v4/auth/login-otp`, async ({ request }) => {
        tokens.push(((await request.json()) as { captcha_token?: string }).captcha_token);
        return tokens.length === 1
          ? HttpResponse.json(CAPTCHA_FAILED, { status: 403 })
          : HttpResponse.json({ success: true, message: 'OTP sent', data: null });
      }),
    );
    renderWithProviders(<LoginForm />);
    await sendLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Please complete the security check and try again.');
    expect(api.reset).toHaveBeenCalledTimes(1);
    expect(navigation.push).not.toHaveBeenCalled();

    await userEvent.click(screen.getAllByRole('button', { name: 'Send OTP' })[0]!);
    await waitFor(() => expect(navigation.push).toHaveBeenCalled());
    expect(tokens).toEqual(['captcha-token-1', 'captcha-token-2']);
  });

  it('shows the security-check message when the widget cannot make a token', async () => {
    enableCaptcha({ failing: true });
    const sent = vi.fn();
    server.use(http.post(`${API}/api/v4/auth/login-otp`, sent));
    renderWithProviders(<LoginForm />);
    await sendLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('Please complete the security check');
    expect(sent).not.toHaveBeenCalled();
  });
});

describe('login with captcha off', () => {
  it('shows 400 PHONE_NOT_SUPPORTED on the phone field', async () => {
    server.use(
      http.post(`${API}/api/v4/auth/login-otp`, () =>
        HttpResponse.json(
          { success: false, message: 'We can’t send codes to this number yet.', code: 'PHONE_NOT_SUPPORTED', data: null },
          { status: 400 },
        ),
      ),
    );
    renderWithProviders(<LoginForm />);
    expect(screen.queryByTestId('captcha')).not.toBeInTheDocument();
    await sendLogin();
    expect(await screen.findByRole('alert')).toHaveTextContent('We can’t send codes to this number yet.');
    expect(screen.getByLabelText('Mobile number')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('sign-up with captcha on', () => {
  it('sends captcha_token with the register call', async () => {
    enableCaptcha();
    let body: unknown;
    server.use(
      http.post(`${API}/api/v4/auth/register`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, message: 'OTP sent', data: { otp_verified: false } });
      }),
    );
    renderWithProviders(<SignupForm />);
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getAllByRole('button', { name: 'Get OTP on WhatsApp' })[0]!);
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith('/verify-otp?flow=signup'));
    expect(body).toEqual({ phone: '+919876543210', captcha_token: 'captcha-token-1' });
  });

  it('shows 400 PHONE_NOT_SUPPORTED inline', async () => {
    enableCaptcha();
    server.use(
      http.post(`${API}/api/v4/auth/register`, () =>
        HttpResponse.json(
          { success: false, message: 'This number isn’t supported.', code: 'PHONE_NOT_SUPPORTED', data: null },
          { status: 400 },
        ),
      ),
    );
    renderWithProviders(<SignupForm />);
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getAllByRole('button', { name: 'Get OTP on WhatsApp' })[0]!);
    expect(await screen.findByRole('alert')).toHaveTextContent('This number isn’t supported.');
  });
});

describe('OTP resend with captcha on', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  async function waitOutCountdown() {
    for (let i = 0; i < 60; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
  }

  it('sends a token with Resend OTP and shows a captcha failure', async () => {
    const { api } = enableCaptcha();
    useOnboardingStore.getState().startOtp('+919876543210', 'login');
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/api/v4/auth/resend-otp`, async ({ request }) => {
        bodies.push(await request.json());
        return bodies.length === 1
          ? HttpResponse.json({ success: true, message: 'Sent', data: null })
          : HttpResponse.json(CAPTCHA_FAILED, { status: 403 });
      }),
    );
    renderWithProviders(<OtpForm />);
    expect(screen.getByTestId('captcha')).toBeInTheDocument();
    await waitOutCountdown();
    fireEvent.click(screen.getByRole('button', { name: 'Resend OTP' }));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith('A new code is on its way.'));
    expect(bodies[0]).toEqual({ phone: '+919876543210', captcha_token: 'captcha-token-1' });
    expect(api.reset).toHaveBeenCalledTimes(1);

    await waitOutCountdown();
    fireEvent.click(screen.getByRole('button', { name: 'Resend OTP' }));
    await waitFor(() =>
      expect(notify.error).toHaveBeenCalledWith('Please complete the security check and try again.'),
    );
    expect(bodies[1]).toEqual({ phone: '+919876543210', captcha_token: 'captcha-token-2' });
    expect(api.reset).toHaveBeenCalledTimes(2);
  });
});
