import type { Observable } from 'rxjs';
import type { CallOptions, Metadata } from '@grpc/grpc-js';
import type { DateFormat } from './dates';
import type { TenantSort } from './tenant-sort';

export type RpcMethod<Request, Response> = (
  request: Request,
  metadata: Metadata,
  options: CallOptions,
) => Observable<Response>;

export type Empty = Record<string, never>;
export type TokenRequest = { token: string };
export type IdRequest = { id: string };
export type KeyRequest = { key: string };

export type AuthenticatedActor = {
  userId: string;
  email: string;
  roleKey: string;
  tenantId: string | null;
};

export type Session = Omit<AuthenticatedActor, 'tenantId'> & {
  tenantId?: string;
  permissionKeys: string[];
  expiresAtMs: number;
};

export type LoginRequest = {
  email: string;
  password: string;
  rememberMe?: boolean;
  userAgent?: string;
  clientIp?: string;
  captchaToken?: string;
};

export type Tokens = { accessToken: string; refreshToken: string };
export type LoginReply = {
  status: number;
  message: string;
  tokens: Tokens;
  preferredLanguage: string;
  appearance: string;
};

export type RoleRecord = { key: string; name: string; permissionKeys: string[] };
export type PermissionModule = {
  name: string;
  key: string;
  type: string;
  children: { name: string; key: string }[];
};
export type RoleInput = Omit<RoleRecord, 'key'>;

export type ProfileRole = {
  key?: string;
  name?: string;
  permissions: string[];
  navbar: string[];
};
export type UserPreferences = {
  preferredLanguage: 'vi' | 'en';
  appearance: 'light' | 'dark';
  currency: string;
  dateFormat: DateFormat;
};
export type Profile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  lastLoginAt?: string;
  role?: ProfileRole;
  tenant?: { id: string; name: string; isActive: boolean };
  preferences: UserPreferences;
};

export type TimelineParticipant = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
};

export type TenantQuery = { search: string; page: number; limit: number; sort: TenantSort };
export type TenantInput = { name: string; description?: string | null };
export type TenantWrite = Omit<TenantInput, 'description'> & {
  description?: string;
  clearDescription?: boolean;
};
export type Tenant = {
  id: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export interface CoreAuthRpc {
  login: RpcMethod<LoginRequest, LoginReply>;
  refresh: RpcMethod<TokenRequest, Tokens>;
  logout: RpcMethod<Partial<TokenRequest>, Empty>;
  authenticateAccessToken: RpcMethod<TokenRequest, { actor?: Session }>;
  forgotPassword: RpcMethod<{ email: string; captchaToken?: string }, Empty>;
  verifyResetToken: RpcMethod<TokenRequest, Empty>;
  resetPassword: RpcMethod<{ token: string; newPassword: string; confirmPassword: string }, Empty>;
}

export interface CoreUserRpc {
  me: RpcMethod<Empty, Profile>;
  changeRole: RpcMethod<IdRequest & { roleKey: string }, Empty>;
  listParticipantsByTenant: RpcMethod<{ tenantId: string }, { items: TimelineParticipant[] }>;
  getProfile: RpcMethod<Empty, Empty>;
  updateProfile: RpcMethod<ProfileUpdate, Empty>;
  getPresignedUploadUrl: RpcMethod<{ filename: string }, Empty>;
  updateAvatar: RpcMethod<{ avatar: string }, Empty>;
  inviteUser: RpcMethod<{ email: string; roleKey: string }, Empty>;
  verifyInviteUser: RpcMethod<{ code: string }, Empty>;
  acceptInvite: RpcMethod<AcceptInviteInput, Empty>;
}

export type ProfileUpdate = {
  firstName?: string;
  lastName?: string;
  preferences?: Partial<UserPreferences>;
};
export type AcceptInviteInput = {
  code: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  confirmPassword?: string;
};

export interface CoreRbacRpc {
  listPermissions: RpcMethod<Empty, { permissions: PermissionModule[] }>;
  listRoles: RpcMethod<Empty, { roles: RoleRecord[] }>;
  findRole: RpcMethod<KeyRequest, RoleRecord>;
  createRole: RpcMethod<RoleRecord, RoleRecord>;
  updateRole: RpcMethod<KeyRequest & RoleInput, RoleRecord>;
}

export interface CoreTenantRpc {
  listTenants: RpcMethod<TenantQuery, { items: Tenant[]; total: number; page: number; limit: number }>;
  createTenant: RpcMethod<TenantWrite, Tenant>;
  updateTenant: RpcMethod<IdRequest & TenantWrite, Tenant>;
  activateTenant: RpcMethod<IdRequest, Tenant>;
  deactivateTenant: RpcMethod<IdRequest, Tenant>;
}
