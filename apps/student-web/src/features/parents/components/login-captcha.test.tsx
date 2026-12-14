import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { disableCaptcha, enableCaptcha } from '@/test/captcha';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { ParentLoginScreen } from './login-screen';

const GENERATE = `${API}/api/v4/parents/auth/otp`;

beforeEach(() => localStorage.clear());
afterEach(disableCaptcha);

describe('ParentLoginScreen with captcha on', () => {
  it('sends captcha_token with the code request, shows CAPTCHA_FAILED and keeps the widget on the code step', async () => {
    const { api } = enableCaptcha();
    const bodies: unknown[] = [];
    server.use(
      http.post(GENERATE, async ({ request }) => {
        bodies.push(await request.json());
        return bodies.length === 1
          ? HttpResponse.json(
              { success: false, message: 'Please complete the security check and try again.', code: 'CAPTCHA_FAILED', data: null },
              { status: 403 },
            )
          : HttpResponse.json({ success: true });
      }),
    );
    renderWithProviders(<ParentLoginScreen />);
    expect(screen.getByTestId('captcha')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email'), 'sunita@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please complete the security check and try again.');
    expect(api.reset).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(bodies).toEqual([
      { method: 'email', contact: 'sunita@example.com', captcha_token: 'captcha-token-1' },
      { method: 'email', contact: 'sunita@example.com', captcha_token: 'captcha-token-2' },
    ]);
    // The code step has its own widget for Resend.
    await waitFor(() => expect(screen.getByTestId('captcha')).toBeInTheDocument());
  });
});
