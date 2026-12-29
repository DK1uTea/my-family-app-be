import { Module } from '@nestjs/common';
import { CoreClientModule } from '@app/core/access/core-client.module';
import { AuthController } from './auth.controller';
import { CompatAuthController } from './compat-auth.controller';
import { RolesController } from './roles.controller';
import { TenantsController } from './tenants.controller';
import { UsersController } from './users.controller';
import { CoreWriteClient } from './core-write.client';

@Module({
  imports: [CoreClientModule],
  controllers: [AuthController, CompatAuthController, RolesController, TenantsController, UsersController],
  providers: [CoreWriteClient],
})
export class CoreGatewayModule {}
