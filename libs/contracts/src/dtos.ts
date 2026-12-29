import { z } from 'zod';
import { TENANT_SORT_OPTIONS } from './tenant-sort';

export const loginSchema = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
  rememberMe: z.boolean().optional(),
  captchaToken: z.string().optional(),
});
export const loginRpcSchema = loginSchema.extend({
  userAgent: z.string().optional(),
  clientIp: z.string().max(45).optional(),
});
export const tokenSchema = z.object({ token: z.string().min(1) });
export const idSchema = z.object({ id: z.string().min(1) });
export const keySchema = z.object({ key: z.string().min(1) });

export const changeRoleSchema = z.object({ roleKey: z.string().min(1) });
export const roleFields = z.object({
  name: z.string().trim().min(1).max(100),
  permissionKeys: z.array(z.string()).max(50),
});
export const createRoleSchema = roleFields.extend({ key: z.string().regex(/^[a-z][a-z0-9-]{1,49}$/) });

export const tenantFields = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(500).nullable().optional(),
}).strict();
export const tenantSearch = z.string().trim().max(150);
export const tenantSort = z.enum(TENANT_SORT_OPTIONS);

export function firstQueryValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

const positiveInteger = z.preprocess(firstQueryValue, z.string().regex(/^\d+$/).transform(Number).pipe(z.int().positive()));
export const paginationSchema = z.object({
  page: positiveInteger.default(1),
  limit: positiveInteger.pipe(z.number().max(100)).default(10),
});
export const tenantQueryRpcSchema = z.object({
  search: tenantSearch,
  page: z.int().positive(),
  limit: z.int().positive().max(100),
  sort: tenantSort,
});

export const forgotPasswordSchema = z.object({
  email: z.email(),
  captchaToken: z.string().optional(),
});
export const resetPasswordSchema = tokenSchema.extend({
  newPassword: z.string().min(1),
  confirmPassword: z.string().min(1),
}).refine((input) => input.newPassword === input.confirmPassword);

export const filenameSchema = z.object({
  filename: z.string().trim().min(1).max(255).refine((value) =>
    value !== '.' && value !== '..' && !value.includes('/') && !value.includes('\\')
      && ![...value].some((character) => character.charCodeAt(0) < 32)),
});
export const profileUpdateSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  preferences: z.object({
    preferredLanguage: z.enum(['vi', 'en']).optional(),
    appearance: z.enum(['light', 'dark']).optional(),
    dateFormat: z.enum(['DD/MM/YYYY', 'DD-MM-YYYY', 'MM/DD/YYYY', 'MM-DD-YYYY']).optional(),
    currency: z.string().length(3).optional(),
  }).optional(),
});
export const avatarSchema = z.object({ avatar: z.string().trim().min(1).max(2048) });
export const inviteUserSchema = z.object({ email: z.email(), roleKey: z.string().min(1) });
export const verifyInviteSchema = z.object({ code: z.string().min(1) });
export const acceptInviteSchema = verifyInviteSchema.extend({
  email: z.email(),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  password: z.string().min(1),
  confirmPassword: z.string().min(1).optional(),
});
