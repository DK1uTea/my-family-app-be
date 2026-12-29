import { isIP } from 'node:net';
import { Body, Controller, Get, Header, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import { ApiNotImplementedResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { LoginRequest, TokenRequest } from '@app/contracts';
import {
  forgotPasswordSchema, loginSchema, resetPasswordSchema, tokenSchema,
} from '@app/contracts/dtos';
import { ApiError, ENV, Public, RawResponse, ZodValidationPipe, type Env } from '@app/core';
import { ZodApiBody } from '../../common/openapi';
import { clearAuthCookies, setAuthCookies, setPreferenceCookies } from './auth-cookies';
import { CoreWriteClient } from './core-write.client';

@ApiTags('Auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly core: CoreWriteClient, @Inject(ENV) private readonly env: Env) {}

  @Post('login')
  @HttpCode(200)
  @RawResponse()
  @Header('Cache-Control', 'no-store')
  @ZodApiBody(loginSchema)
  async login(
    @Body(new ZodValidationPipe(loginSchema, 'AUTH_LOGIN_MISSING_CREDENTIALS')) input: LoginRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const forwarded = request.get('x-forwarded-for')?.split(',')[0]?.trim() || request.get('x-real-ip') || '';
    const result = await this.core.call(this.core.transport.auth.login, {
      ...input,
      userAgent: request.get('user-agent') ?? '',
      clientIp: isIP(forwarded) ? forwarded : '',
    });
    const secure = this.env.NODE_ENV !== 'development';
    setAuthCookies(response, result.tokens, secure, 'strict');
    setPreferenceCookies(response, result.preferredLanguage, result.appearance, secure);
    return { status: result.status, message: result.message, data: result.tokens };
  }

  @Post('refresh-token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const token: unknown = request.cookies?.refreshToken;
    if (typeof token !== 'string' || !token) {
      clearAuthCookies(response);
      throw new ApiError(401, 'AUTH_REFRESH_TOKEN_MISSING');
    }
    try {
      const tokens = await this.core.call(this.core.transport.auth.refresh, { token });
      setAuthCookies(response, tokens, this.env.NODE_ENV !== 'development', 'lax');
      return { accessToken: tokens.accessToken };
    } catch (error) {
      if (error instanceof ApiError && error.getStatus() === 401) clearAuthCookies(response);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(200)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const refreshToken: unknown = request.cookies?.refreshToken;
    await this.core.call(this.core.transport.auth.logout, {
      token: typeof refreshToken === 'string' ? refreshToken : undefined,
    }).catch(() => undefined);
    clearAuthCookies(response);
  }

  @Post('forgot-password')
  @ApiNotImplementedResponse()
  @ZodApiBody(forgotPasswordSchema)
  forgotPassword(@Body(new ZodValidationPipe(forgotPasswordSchema, 'AUTH_FORGOT_PASSWORD_INVALID')) input: {
    email: string;
    captchaToken?: string;
  }) {
    return this.core.transport.call(this.core.transport.auth.forgotPassword, input);
  }

  @Get('verify-reset-token')
  @ApiNotImplementedResponse()
  verifyResetToken(@Query(new ZodValidationPipe(tokenSchema, 'AUTH_RESET_TOKEN_INVALID')) input: TokenRequest) {
    return this.core.transport.call(this.core.transport.auth.verifyResetToken, input);
  }

  @Post('reset-password')
  @ApiNotImplementedResponse()
  @ZodApiBody(resetPasswordSchema)
  resetPassword(@Body(new ZodValidationPipe(resetPasswordSchema, 'AUTH_RESET_PASSWORD_INVALID')) input: {
    token: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return this.core.transport.call(this.core.transport.auth.resetPassword, input);
  }
}
