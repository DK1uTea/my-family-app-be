import { asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { nowUtc } from "@app/contracts/dates";
import { tenants } from "@app/schema";
import { Inject, Injectable } from '@nestjs/common';
import { DATABASE, type Database } from '@app/third-party/database';
import type { TenantListQuery, TenantPage, TenantRecord } from "./tenants.types";
import type { TenantsRepository } from "./tenants.repository";

function searchCondition(search: string) {
  const value = search.trim();
  return value
    ? or(ilike(tenants.id, `%${value}%`), ilike(tenants.name, `%${value}%`))
    : undefined;
}

@Injectable()
export class DrizzleTenantsRepository implements TenantsRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(query: TenantListQuery): Promise<TenantPage> {
    const where = searchCondition(query.search);
    const createdAtOrder = query.sort === "createdAt:asc"
      ? asc(tenants.createdAt)
      : desc(tenants.createdAt);
    const [items, totals] = await Promise.all([
      this.db.select().from(tenants).where(where)
        .orderBy(createdAtOrder, asc(tenants.id))
        .limit(query.limit).offset((query.page - 1) * query.limit),
      this.db.select({ total: count() }).from(tenants).where(where),
    ]);

    return {
      items,
      total: totals[0]?.total ?? 0,
      page: query.page,
      limit: query.limit,
    };
  }

  async create(payload: Pick<TenantRecord, "id" | "name" | "description">): Promise<TenantRecord | null> {
    const rows = await this.db.insert(tenants).values(payload)
      .onConflictDoNothing({ target: tenants.id }).returning();
    return rows[0] ?? null;
  }

  async update(
    id: string,
    payload: Pick<TenantRecord, "name"> & { description?: string | null },
  ): Promise<TenantRecord | null> {
    const rows = await this.db.update(tenants).set({
      name: payload.name,
      ...(payload.description === undefined ? {} : { description: payload.description }),
      updatedAt: nowUtc(),
    })
      .where(eq(tenants.id, id)).returning();
    return rows[0] ?? null;
  }

  async updateStatus(id: string, isActive: boolean): Promise<TenantRecord | null> {
    const rows = await this.db.update(tenants).set({ isActive, updatedAt: nowUtc() })
      .where(eq(tenants.id, id)).returning();
    return rows[0] ?? null;
  }
}
