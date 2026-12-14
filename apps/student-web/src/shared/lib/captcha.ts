import { ApiError, isApiError } from './errors';

/** Cloudflare Turnstile helpers shared by the API modules and `@/shared/ui/captcha` (the widget). */

export const CAPTCHA_FAILED = 'CAPTCHA_FAILED';
export const CAPTCHA_MESSAGE = 'Please complete the security check and try again.';

/** The body field the backend reads (`captcha_token`), or nothing when captcha is off. */
export const captchaField = (token: string | undefined) => (token ? { captcha_token: token } : {});

/** The error a request fails with when no token could be had (shown like the backend's 403 CAPTCHA_FAILED). */
export const captchaError = () => new ApiError({ status: 403, code: CAPTCHA_FAILED, message: CAPTCHA_MESSAGE });

export const isCaptchaFailure = (error: unknown) => isApiError(error) && error.code === CAPTCHA_FAILED;
