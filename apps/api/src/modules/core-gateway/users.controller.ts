import { Body, Controller, Get, Inject, Param, Patch, Post, Put, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiBearerAuth, ApiNotImplementedResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import type { AcceptInviteInput, ProfileUpdate } from '@app/contracts';
import {
  acceptInviteSchema, avatarSchema, changeRoleSchema, filenameSchema,
  inviteUserSchema, profileUpdateSchema, verifyInviteSchema,
} from '@app/contracts/dtos';
import { CurrentUser, ENV, Public, RequireRoles, UserRole, ZodValidationPipe, type CurrentSession, type Env } from '@app/core';
import { CoreReadClient } from '@app/core/access/core-read.client';
import { ZodApiBody } from '../../common/openapi';
import { setPreferenceCookies } from './auth-cookies';
import { CoreWriteClient } from './core-write.client';

@ApiTags('Users')
@ApiCookieAuth('accessToken')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly reads: CoreReadClient,
    private readonly core: CoreWriteClient,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('me')
  async me(@CurrentUser() current: CurrentSession, @Res({ passthrough: true }) response: Response) {
    const { preferences, avatar, tenant, lastLoginAt, ...profile } = await this.reads.me(current.actor.userId, current.token);
    const { preferredLanguage, appearance, ...settings } = preferences;
    setPreferenceCookies(response, preferredLanguage, appearance, this.env.NODE_ENV !== 'development');
    return {
      ...profile,
      avatar: avatar ?? null,
      tenant: tenant ?? null,
      lastLoginAt: lastLoginAt ?? null,
      settings: { ...settings, preferredLanguage, appearance, theme: appearance },
    };
  }

  @Put(':id/role')
  @RequireRoles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ZodApiBody(changeRoleSchema)
  async changeRole(
    @CurrentUser() current: CurrentSession,
    @Param('id', new ZodValidationPipe(z.uuid(), 'USER_ROLE_ASSIGNMENT_INVALID')) id: string,
    @Body(new ZodValidationPipe(changeRoleSchema, 'USER_ROLE_ASSIGNMENT_INVALID')) input: { roleKey: string },
  ) {
    await this.core.call(this.core.transport.users.changeRole, { id, ...input }, current.token);
  }

  @Get('profile')
  @ApiNotImplementedResponse()
  profile(@CurrentUser() current: CurrentSession) {
    return this.core.transport.call(this.core.transport.users.getProfile, {}, current.token);
  }

  @Put('profile')
  @ApiNotImplementedResponse()
  @ZodApiBody(profileUpdateSchema)
  updateProfile(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(profileUpdateSchema, 'USER_PROFILE_INVALID')) input: ProfileUpdate,
  ) {
    return this.core.call(this.core.transport.users.updateProfile, input, current.token);
  }

  @Get('presigned-upload-url')
  @ApiNotImplementedResponse()
  avatarUpload(
    @CurrentUser() current: CurrentSession,
    @Query(new ZodValidationPipe(filenameSchema, 'USER_AVATAR_FILENAME_INVALID')) input: { filename: string },
  ) {
    return this.core.transport.call(this.core.transport.users.getPresignedUploadUrl, input, current.token);
  }

  @Patch('avatar')
  @ApiNotImplementedResponse()
  @ZodApiBody(avatarSchema)
  updateAvatar(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(avatarSchema, 'USER_AVATAR_INVALID')) input: { avatar: string },
  ) {
    return this.core.call(this.core.transport.users.updateAvatar, input, current.token);
  }

  @Post('invite-user')
  @RequireRoles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @ApiNotImplementedResponse()
  @ZodApiBody(inviteUserSchema)
  invite(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(inviteUserSchema, 'USER_INVITE_INVALID')) input: { email: string; roleKey: string },
  ) {
    return this.core.call(this.core.transport.users.inviteUser, input, current.token);
  }

  @Post('verify-invite-user')
  @Public()
  @ApiNotImplementedResponse()
  @ZodApiBody(verifyInviteSchema)
  verifyInvite(@Body(new ZodValidationPipe(verifyInviteSchema, 'USER_INVITE_INVALID')) input: { code: string }) {
    return this.core.transport.call(this.core.transport.users.verifyInviteUser, input);
  }

  @Post('accept-invite')
  @Public()
  @ApiNotImplementedResponse()
  @ZodApiBody(acceptInviteSchema)
  acceptInvite(@Body(new ZodValidationPipe(acceptInviteSchema, 'USER_INVITE_INVALID')) input: AcceptInviteInput) {
    return this.core.call(this.core.transport.users.acceptInvite, input);
  }
}
