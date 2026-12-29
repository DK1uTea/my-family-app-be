import { describe, expect, it, vi } from 'vitest';
import type { RolesRepository } from '@app/layer-data/core/roles';
import type { TenantsRepository } from '@app/layer-data/core/tenants';
import type { UsersRepository } from '@app/layer-data/core/users';
import { RolesService } from '../apps/core/src/modules/rbac/roles.service';
import { TenantsService } from '../apps/core/src/modules/tenants/tenants.service';
import { UsersService } from '../apps/core/src/modules/users/users.service';

describe('RolesService', () => {
  const role = { key: 'member', name: 'Member', permissionKeys: ['event-timeline.read'] };
  function repository() {
    return {
      list: vi.fn<RolesRepository['list']>(),
      findByKey: vi.fn<RolesRepository['findByKey']>().mockResolvedValue(role),
      findUserRoleKey: vi.fn<RolesRepository['findUserRoleKey']>().mockResolvedValue('admin'),
      findUserTenantId: vi.fn<RolesRepository['findUserTenantId']>().mockResolvedValue('family'),
      create: vi.fn<RolesRepository['create']>(),
      update: vi.fn<RolesRepository['update']>(),
      assign: vi.fn<RolesRepository['assign']>(),
      assignWithinTenant: vi.fn<RolesRepository['assignWithinTenant']>().mockResolvedValue(true),
    };
  }

  it('restricts administrators to assigning roles within their own tenant', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    expect(await service.assignForActor('actor', 'target', 'member')).toBe('assigned');
    expect(repo.assignWithinTenant).toHaveBeenCalledWith('target', 'family', 'member');
    expect(repo.assign).not.toHaveBeenCalled();
    expect(await service.assignForActor('actor', 'actor', 'member')).toBe('forbidden');
    expect(await service.assignForActor('actor', 'target', 'super_admin')).toBe('forbidden');
  });

  it('reserves built-in roles and excludes tenant-management permissions from custom roles', async () => {
    const repo = repository();
    const service = new RolesService(repo);
    expect(await service.updateForAdmin('admin', role)).toEqual({ kind: 'reserved' });
    expect(await service.updateForAdmin('member', { ...role, permissionKeys: ['tenant-management.read'] }))
      .toEqual({ kind: 'invalid_permissions' });
    expect(repo.update).not.toHaveBeenCalled();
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
