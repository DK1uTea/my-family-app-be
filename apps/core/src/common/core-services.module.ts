import { Module } from '@nestjs/common';
import { CoreDataModule } from '@app/layer-data/core/core-data.module';
import { AuthService } from '../modules/auth/auth.service';
import { RolesService } from '../modules/rbac/roles.service';
import { TenantsService } from '../modules/tenants/tenants.service';
import { UsersService } from '../modules/users/users.service';
import { CoreSessionService } from './core-session.service';

const services = [AuthService, RolesService, TenantsService, UsersService, CoreSessionService];

@Module({ imports: [CoreDataModule], providers: services, exports: services })
export class CoreServicesModule {}
