import { Controller, Get, Header, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiQuery, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { filenameSchema } from '@app/contracts/dtos';
import {
  CurrentUser, EnvModule, PermissionKey, RequirePermissions, ZodValidationPipe, requireTenantScope, type CurrentSession,
} from '@app/core';
import { StorageService } from '@app/third-party/storage.service';

@ApiTags('Storage')
@ApiCookieAuth('accessToken')
@ApiBearerAuth()
@Controller('storage')
class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Get('presigned-upload-url')
  @RequirePermissions(PermissionKey.EventTimeline.Upload)
  @Header('Cache-Control', 'no-store')
  @ApiQuery({ name: 'filename' })
  @ApiServiceUnavailableResponse({ description: 'STORAGE_NOT_CONFIGURED' })
  uploadUrl(
    @CurrentUser() current: CurrentSession,
    @Query(new ZodValidationPipe(filenameSchema, 'STORAGE_FILENAME_INVALID')) input: { filename: string },
  ) {
    const tenantId = requireTenantScope(current.actor, 'STORAGE_TENANT_REQUIRED');
    return this.storage.presignUpload(input.filename, tenantId);
  }
}

@Module({ imports: [EnvModule], controllers: [StorageController], providers: [StorageService] })
export class StorageModule {}
