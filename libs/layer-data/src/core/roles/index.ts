export type { RoleRecord, RolesRepository } from './roles.repository';
export { DrizzleRolesRepository } from './roles.drizzle-adapter';

export const ROLES_REPOSITORY = Symbol('ROLES_REPOSITORY');
