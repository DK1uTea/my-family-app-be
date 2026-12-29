import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '@app/core/env';

@Injectable()
export class CaptchaService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async verify(token: string | undefined): Promise<boolean> {
    if (this.env.NODE_ENV !== 'production' && this.env.SKIP_CAPTCHA_VERIFICATION) return true;
    if (!token || !this.env.RECAPTCHA_SECRET_KEY) return false;
    try {
      const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret: this.env.RECAPTCHA_SECRET_KEY, response: token }),
        signal: AbortSignal.timeout(Math.max(1, this.env.CORE_GRPC_TIMEOUT_MS - 1000)),
      });
      if (!response.ok) return false;
      const result = await response.json();
      return result.success === true && typeof result.score === 'number' && result.score >= 0.5;
    } catch {
      return false;
    }
  }
}
