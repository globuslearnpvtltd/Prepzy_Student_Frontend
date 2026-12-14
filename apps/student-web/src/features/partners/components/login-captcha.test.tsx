import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { disableCaptcha, enableCaptcha } from '@/test/captcha';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { PartnerLogin } from './login-screen';
import { PartnerSignup } from './signup-screen';

const V4 = `${API}/api/v4/partners`;
const CAPTCHA_FAILED = { success: false, message: 'Please complete the security check and try again.', code: 'CAPTCHA_FAILED', data: null };

afterEach(disableCaptcha);

describe('partner OTP sends with captcha on', () => {
  it('login: shows CAPTCHA_FAILED, then sends a fresh token and shows the widget for Resend', async () => {
    const { api } = enableCaptcha();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${V4}/auth/login/otp`, async ({ request }) => {
        bodies.push(await request.json());
        return bodies.length === 1 ? HttpResponse.json(CAPTCHA_FAILED, { status: 403 }) : HttpResponse.json({ success: true });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<PartnerLogin />);
    expect(screen.getByTestId('captcha')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please complete the security check and try again.');
    expect(api.reset).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findAllByText('Verify your number')).not.toHaveLength(0);
    expect(bodies).toEqual([
      { phone: '+919876543210', captcha_token: 'captcha-token-1' },
      { phone: '+919876543210', captcha_token: 'captcha-token-2' },
    ]);
    await waitFor(() => expect(screen.getByTestId('captcha')).toBeInTheDocument());
  });

  it('sign-up: sends captcha_token with the details', async () => {
    enableCaptcha();
    let body: unknown;
    server.use(
      http.post(`${V4}/auth/signup/otp`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true });
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<PartnerSignup />);
    await user.type(screen.getByLabelText('First name'), 'Anita');
    await user.type(screen.getByLabelText('Last name'), 'Sharma');
    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Get OTP on WhatsApp' }));
    expect(await screen.findAllByText('Verify your number')).not.toHaveLength(0);
    expect(body).toEqual({ firstName: 'Anita', lastName: 'Sharma', phone: '+919876543210', captcha_token: 'captcha-token-1' });
  });
});
