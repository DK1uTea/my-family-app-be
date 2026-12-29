import { Module } from '@nestjs/common';
import { EnvModule } from '@app/core/env';
import { CoreServicesModule } from './common/core-services.module';
import { CaptchaService } from './modules/auth/captcha.service';
import { CoreAuthGrpcController } from './modules/auth/core-auth.grpc-controller';
import { CoreRbacGrpcController } from './modules/rbac/core-rbac.grpc-controller';
import { CoreTenantGrpcController } from './modules/tenants/core-tenant.grpc-controller';
import { CoreUserGrpcController } from './modules/users/core-user.grpc-controller';

@Module({
  imports: [EnvModule, CoreServicesModule],
  controllers: [CoreAuthGrpcController, CoreRbacGrpcController, CoreTenantGrpcController, CoreUserGrpcController],
  providers: [CaptchaService],
})
export class CoreAppModule {}
