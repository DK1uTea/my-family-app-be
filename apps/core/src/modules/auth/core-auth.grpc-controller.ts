import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { CORE_AUTH, type LoginReply, type LoginRequest, type TokenRequest } from '@app/contracts';
import { loginRpcSchema } from '@app/contracts/dtos';
import { CoreSessionService } from '../../common/core-session.service';
import { failRpc, parseRpc } from '../../common/rpc-errors';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { CaptchaService } from './captcha.service';
import { verifyAccessToken } from './auth.jwt';

@Controller()
export class CoreAuthGrpcController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly sessions: CoreSessionService,
    private readonly captcha: CaptchaService,
  ) {}

  @GrpcMethod(CORE_AUTH)
  async login(input: LoginRequest): Promise<LoginReply> {
    const credentials = parseRpc(loginRpcSchema, input, 'AUTH_LOGIN_MISSING_CREDENTIALS');
    if (!await this.captcha.verify(credentials.captchaToken)) failRpc(400, 'AUTH_CAPTCHA_FAILED');
    const result = await this.auth.login(credentials);
    if (!result.success || !result.data) {
      failRpc(result.status, result.errorCode ?? 'AUTH_LOGIN_FAILED', {
        attemptsRemaining: result.attemptsRemaining,
        loginBlockDuration: result.loginBlockDuration,
      });
    }
    const claims = await verifyAccessToken(result.data.accessToken);
    const profile = claims ? await this.users.findProfileById(claims.sub) : null;
    return {
      status: result.status,
      message: result.message ?? 'OK',
      tokens: result.data,
      preferredLanguage: profile?.preferences.preferredLanguage ?? 'vi',
      appearance: profile?.preferences.appearance ?? 'light',
    };
  }

  @GrpcMethod(CORE_AUTH)
  async refresh(input: TokenRequest) {
    if (!input.token) failRpc(401, 'AUTH_REFRESH_TOKEN_MISSING');
    const result = await this.auth.refresh(input.token);
    if (!result.success || !result.data) failRpc(401, result.message ?? 'AUTH_REFRESH_TOKEN_INVALID');
    return result.data;
  }

  @GrpcMethod(CORE_AUTH)
  async logout(input: Partial<TokenRequest>) {
    await this.auth.logout(input.token);
    return {};
  }

  @GrpcMethod(CORE_AUTH)
  async authenticateAccessToken(input: TokenRequest) {
    return { actor: input.token ? await this.sessions.authenticate(input.token) : undefined };
  }

  @GrpcMethod(CORE_AUTH)
  forgotPassword() {
    // TODO: Persist a single-use reset token and send the reset email.
    failRpc(501, 'AUTH_FORGOT_PASSWORD_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_AUTH)
  verifyResetToken() {
    // TODO: Check reset token validity and expiry.
    failRpc(501, 'AUTH_VERIFY_RESET_TOKEN_NOT_IMPLEMENTED');
  }

  @GrpcMethod(CORE_AUTH)
  resetPassword() {
    // TODO: Consume the reset token and revoke existing refresh tokens atomically.
    failRpc(501, 'AUTH_RESET_PASSWORD_NOT_IMPLEMENTED');
  }
}
