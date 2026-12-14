import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { disableCaptcha, enableCaptcha } from '@/test/captcha';
import { renderWithProviders } from '@/test/render';
import { API, server } from '@/test/server';
import { SchoolsLogin } from './schools-login';

const OTP = `${API}/api/v4/schools/auth/otp`;

afterEach(disableCaptcha);

describe('SchoolsLogin with captcha on', () => {
  it('sends captcha_token with the code request and with Resend', async () => {
    const { api } = enableCaptcha();
    const bodies: unknown[] = [];
    server.use(
      http.post(OTP, async ({ request }) => {
        bodies.push(await request.json());
        return bodies.length < 3
          ? HttpResponse.json({ success: true })
          : HttpResponse.json(
              { success: false, message: 'Please complete the security check and try again.', code: 'CAPTCHA_FAILED', data: null },
              { status: 403 },
            );
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<SchoolsLogin />);
    expect(screen.getByTestId('captcha')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'anita@school.edu');
    await user.click(screen.getByRole('button', { name: 'Send verification code' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(bodies[0]).toEqual({ email: 'anita@school.edu', captcha_token: 'captcha-token-1' });

    // The code step mounts its own widget for Resend.
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Resend' }));
    await waitFor(() => expect(bodies).toHaveLength(2));
    expect(bodies[1]).toMatchObject({ email: 'anita@school.edu', captcha_token: expect.stringMatching(/^captcha-token-/) });

    await user.click(screen.getByRole('button', { name: 'Resend' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Please complete the security check and try again.');
  });
});
