import { Body, Controller, Get, HttpCode, Post, Put, Req, Res } from '@nestjs/common';
import { ApiNotImplementedResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import type { AcceptInviteInput } from '@app/contracts';
import { acceptInviteSchema, loginSchema, verifyInviteSchema } from '@app/contracts/dtos';
import { ApiError, Public, RawResponse, ZodValidationPipe } from '@app/core';
import { ZodApiBody } from '../../common/openapi';
import { clearAuthCookies } from './auth-cookies';
import { CoreWriteClient } from './core-write.client';

@ApiTags('Auth')
@Public()
@Controller()
export class CompatAuthController {
  constructor(private readonly core: CoreWriteClient) {}

  @Get('auth/socket-token')
  @RawResponse()
  socketToken(@Req() request: Request) {
    const token: unknown = request.cookies?.accessToken;
    if (typeof token !== 'string' || !token) throw new ApiError(401, 'AUTH_SESSION_INVALID');
    return { status: 200, data: { token } };
  }

  @Put('clear-cookies')
  @RawResponse()
  clear(@Res({ passthrough: true }) response: Response) {
    clearAuthCookies(response);
    return { message: 'Cookies cleared' };
  }

  @Post('auth/verify-invite-user')
  @HttpCode(200)
  @ApiNotImplementedResponse()
  @ZodApiBody(verifyInviteSchema)
  verifyInvite(@Body(new ZodValidationPipe(verifyInviteSchema, 'USER_INVITE_INVALID')) input: { code: string }) {
    return this.core.transport.call(this.core.transport.users.verifyInviteUser, input);
  }

  @Post('auth/accept-invite')
  @HttpCode(200)
  @ApiNotImplementedResponse()
  @ZodApiBody(acceptInviteSchema)
  acceptInvite(@Body(new ZodValidationPipe(acceptInviteSchema, 'USER_INVITE_INVALID')) input: AcceptInviteInput) {
    return this.core.call(this.core.transport.users.acceptInvite, input);
  }

  @Post('auth/registration-token')
  @ApiNotImplementedResponse()
  @ZodApiBody(loginSchema.pick({ email: true, password: true }))
  registrationToken(@Body(new ZodValidationPipe(loginSchema.pick({ email: true, password: true }),
    'AUTH_REGISTRATION_CREDENTIALS_MISSING')) _input: unknown) {
    // TODO: Issue an avatar upload session after successful invite acceptance.
    throw new ApiError(501, 'AUTH_REGISTRATION_TOKEN_NOT_IMPLEMENTED');
  }
}
