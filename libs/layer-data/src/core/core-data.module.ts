import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/third-party/database';
import { AUTH_REPOSITORY, DrizzleAuthRepository } from './auth';
import { ROLES_REPOSITORY, DrizzleRolesRepository } from './roles';
import { TENANTS_REPOSITORY, DrizzleTenantsRepository } from './tenants';
import { USERS_REPOSITORY, DrizzleUsersRepository } from './users';

const repositories = [
  { provide: AUTH_REPOSITORY, useClass: DrizzleAuthRepository },
  { provide: ROLES_REPOSITORY, useClass: DrizzleRolesRepository },
  { provide: TENANTS_REPOSITORY, useClass: DrizzleTenantsRepository },
  { provide: USERS_REPOSITORY, useClass: DrizzleUsersRepository },
];

@Module({ imports: [DatabaseModule], providers: repositories, exports: repositories })
export class CoreDataModule {}
