import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from "node:crypto";

import {
  TENANTS_REPOSITORY,
  type TenantListQuery,
  type TenantPage,
  type TenantsRepository,
} from "@app/layer-data/core/tenants";

@Injectable()
export class TenantsService {
  constructor(@Inject(TENANTS_REPOSITORY) private readonly repo: TenantsRepository) {}

  list(query: TenantListQuery): Promise<TenantPage> {
    return this.repo.list(query);
  }

  create(payload: { name: string; description: string | null }) {
    const slug = payload.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/đ/g, "d")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 13)
      .replace(/-+$/g, "") || "tenant";

    return this.repo.create({ ...payload, id: `${slug}-${randomUUID()}` });
  }

  update(id: string, payload: { name: string; description?: string | null }) {
    return this.repo.update(id, payload);
  }

  activate(id: string) {
    return this.repo.updateStatus(id, true);
  }

  deactivate(id: string) {
    return this.repo.updateStatus(id, false);
  }
}
