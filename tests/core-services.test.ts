import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '@app/core/access/permissions';
import type { RolesRepository } from '@app/layer-data/core/roles';
import type { TenantsRepository } from '@app/layer-data/core/tenants';
import type { UsersRepository } from '@app/layer-data/core/users';
import { RolesService } from '../apps/core/src/modules/rbac/roles.service';
import { TenantsService } from '../apps/core/src/modules/tenants/tenants.service';
import { UsersService } from '../apps/core/src/modules/users/users.service';

describe('RolesService', () => {
  const role = { key: 'member', name: 'Member', permissionKeys: ['event-timeline.read'] };
  const admin = { userId: 'actor', roleKey: UserRole.ADMIN, tenantId: 'family' };
  const superAdmin = { userId: 'super-user', roleKey: UserRole.SUPER_ADMIN };

  function repository() {
    return {
      list: vi.fn<RolesRepository['list']>(),
      findByKey: vi.fn<RolesRepository['findByKey']>().mockResolvedValue(role),
      findUserTenantId: vi.fn<RolesRepository['findUserTenantId']>(),
      create: vi.fn<RolesRepository['create']>(),
      update: vi.fn<RolesRepository['update']>(),
      assign: vi.fn<RolesRepository['assign']>(),
      assignWithinTenant: vi.fn<RolesRepository['assignWithinTenant']>().mockResolvedValue(true),
    };
  }

  it('uses the resolved admin tenant for same-tenant and cross-tenant assignment', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    expect(await service.assignForActor(admin, 'target', 'member')).toBe('assigned');
    expect(repo.assignWithinTenant).toHaveBeenCalledWith('target', 'family', 'member');

    repo.assignWithinTenant.mockResolvedValueOnce(false);
    expect(await service.assignForActor(admin, 'other-tenant-user', 'member')).toBe('not_found');
    expect(repo.assignWithinTenant).toHaveBeenLastCalledWith('other-tenant-user', 'family', 'member');
    expect(repo.findUserTenantId).not.toHaveBeenCalled();
    expect(repo.assign).not.toHaveBeenCalled();
  });

  it.each([
    ['admin self-demotion', admin, 'actor', 'member'],
    ['super-admin promotion', admin, 'target', UserRole.SUPER_ADMIN],
    ['assignment by a child', { ...admin, roleKey: UserRole.CHILD }, 'target', 'member'],
    ['assignment by an unscoped admin', { ...admin, tenantId: undefined }, 'target', 'member'],
  ] as const)('forbids %s', async (_case, actor, target, roleKey) => {
    const repo = repository();
    expect(await new RolesService(repo).assignForActor(actor, target, roleKey)).toBe('forbidden');
    expect(repo.assignWithinTenant).not.toHaveBeenCalled();
    expect(repo.assign).not.toHaveBeenCalled();
  });

  it('allows a super-admin to reassign a user in any tenant', async () => {
    const repo = repository();
    repo.findUserTenantId.mockResolvedValue('other-family');
    repo.assign.mockResolvedValue(true);
    expect(await new RolesService(repo).assignForActor(superAdmin, 'other-tenant-user', 'member')).toBe('assigned');
    expect(repo.findUserTenantId).toHaveBeenCalledExactlyOnceWith('other-tenant-user');
    expect(repo.assign).toHaveBeenCalledExactlyOnceWith('other-tenant-user', 'member');
    expect(repo.assignWithinTenant).not.toHaveBeenCalled();
  });

  it('requires an existing role and a tenant-scoped target for a super-admin assignment', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    repo.findByKey.mockResolvedValueOnce(null);
    expect(await service.assignForActor(superAdmin, 'target', 'missing-role')).toBe('not_found');
    expect(repo.findUserTenantId).not.toHaveBeenCalled();

    repo.findUserTenantId.mockResolvedValueOnce(null);
    expect(await service.assignForActor(superAdmin, 'unscoped-target', 'member')).toBe('not_found');
    expect(repo.assign).not.toHaveBeenCalled();
  });

  it('reserves built-in roles and excludes tenant-management permissions from custom roles', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    expect(await service.updateForAdmin('admin', role)).toEqual({ kind: 'reserved' });
    expect(await service.updateForAdmin('member', { ...role, permissionKeys: ['tenant-management.read'] }))
      .toEqual({ kind: 'invalid_permissions' });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('deduplicates permissions and reports when a custom role cannot be found', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    repo.update.mockResolvedValueOnce(role).mockResolvedValueOnce(null);
    const input = { name: role.name, permissionKeys: [...role.permissionKeys, ...role.permissionKeys] };
    expect(await service.updateForAdmin(role.key, input)).toEqual({ kind: 'updated', role });
    expect(repo.update).toHaveBeenCalledExactlyOnceWith(role.key, { name: role.name, permissionKeys: role.permissionKeys });
    expect(await service.updateForAdmin('missing-role', input)).toEqual({ kind: 'not_found' });
  });
});

describe('TenantsService', () => {
  it('uses a bounded tenant ID and writes activation changes', async () => {
    const repo = {
      create: vi.fn<TenantsRepository['create']>(),
      list: vi.fn<TenantsRepository['list']>(),
      update: vi.fn<TenantsRepository['update']>(),
      updateStatus: vi.fn<TenantsRepository['updateStatus']>(),
    };
    const service = new TenantsService(repo);
    await service.create({ name: 'Đông An Extended Name', description: null });
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ id: expect.stringMatching(/^dong-an-exten-[a-f0-9-]{36}$/) }));
    await service.deactivate('family');
    await service.activate('family');
    expect(repo.updateStatus.mock.calls).toEqual([['family', false], ['family', true]]);
  });
});

describe('UsersService', () => {
  it('derives the navbar from role permissions and reads participants by tenant', async () => {
    const profile = {
      id: 'user', email: 'member@example.test', firstName: 'One', lastName: 'Member', avatar: null,
      lastLoginAt: null, tenant: null, role: { key: 'member', permissions: ['event-timeline.read'] },
      preferences: { preferredLanguage: 'vi', appearance: 'light', currency: 'VND', dateFormat: 'DD/MM/YYYY' },
    } as const;
    const repository = {
      findProfileById: vi.fn<UsersRepository['findProfileById']>().mockResolvedValue({
        ...profile, role: { ...profile.role, permissions: [...profile.role.permissions] },
      }),
      updateProfile: vi.fn<UsersRepository['updateProfile']>(),
      listParticipantsByTenant: vi.fn<UsersRepository['listParticipantsByTenant']>().mockResolvedValue([]),
    };
    const service = new UsersService(repository);
    expect(await service.findProfileById('user')).toMatchObject({ role: { navbar: ['event-timeline'] } });
    expect(await service.listParticipantsByTenant('family')).toEqual([]);
    expect(repository.listParticipantsByTenant).toHaveBeenCalledWith('family');
  });
});
