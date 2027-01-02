import { Body, Controller, Get, Header, HttpCode, Post, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiNotImplementedResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AcceptInviteInput } from '@app/contracts';
import { acceptInviteSchema, loginSchema, verifyInviteSchema } from '@app/contracts/dtos';
import { ApiError, CurrentUser, Public, RawResponse, ZodValidationPipe, type CurrentSession } from '@app/core';
import { ZodApiBody } from '../../common/openapi';
import { clearAuthCookies } from './auth-cookies';
import { CoreWriteClient } from './core-write.client';

@ApiTags('Auth')
@Controller()
export class CompatAuthController {
  constructor(private readonly core: CoreWriteClient) {}

  @Get('auth/socket-token')
  @Header('Cache-Control', 'no-store')
  @ApiCookieAuth('accessToken')
  @ApiBearerAuth()
  @RawResponse()
  socketToken(@CurrentUser() current: CurrentSession) {
    return { status: 200, data: { token: current.token } };
  }

  @Put('clear-cookies')
  @Public()
  @RawResponse()
  clear(@Res({ passthrough: true }) response: Response) {
    clearAuthCookies(response);
    return { message: 'Cookies cleared' };
  }

  @Post('auth/verify-invite-user')
  @Public()
  @HttpCode(200)
  @ApiNotImplementedResponse()
  @ZodApiBody(verifyInviteSchema)
  verifyInvite(@Body(new ZodValidationPipe(verifyInviteSchema, 'USER_INVITE_INVALID')) input: { code: string }) {
    return this.core.transport.call(this.core.transport.users.verifyInviteUser, input);
  }

  @Post('auth/accept-invite')
  @Public()
  @HttpCode(200)
  @ApiNotImplementedResponse()
  @ZodApiBody(acceptInviteSchema)
  acceptInvite(@Body(new ZodValidationPipe(acceptInviteSchema, 'USER_INVITE_INVALID')) input: AcceptInviteInput) {
    return this.core.call(this.core.transport.users.acceptInvite, input);
  }

  @Post('auth/registration-token')
  @Public()
  @ApiNotImplementedResponse()
  @ZodApiBody(loginSchema.pick({ email: true, password: true }))
  registrationToken(@Body(new ZodValidationPipe(loginSchema.pick({ email: true, password: true }),
    'AUTH_REGISTRATION_CREDENTIALS_MISSING')) _input: unknown) {
    // TODO: Issue an avatar upload session after successful invite acceptance.
    throw new ApiError(501, 'AUTH_REGISTRATION_TOKEN_NOT_IMPLEMENTED');
  }
}
