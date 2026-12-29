import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { timelineEventAlbumLinks, timelineEventParticipants, timelineEvents, type TimelineEvent } from '@app/schema';
import { DATABASE, type Database } from '@app/third-party/database';
import { nowUtc } from '@app/contracts/dates';
import type { EventTimelineRepository } from './event-timeline.repository';
import type { TimelineEventCreate, TimelineEventRecord, TimelineEventUpdate } from './event-timeline.types';

type RelatedValue = { eventId: string; value: string };

function groupByEvent(rows: RelatedValue[]) {
  const grouped = new Map<string, string[]>();
  for (const { eventId, value } of rows) {
    const existing = grouped.get(eventId);
    if (existing) existing.push(value);
    else grouped.set(eventId, [value]);
  }
  return grouped;
}

@Injectable()
export class DrizzleEventTimelineRepository implements EventTimelineRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  private async attachRelations(tenantId: string, rows: TimelineEvent[]): Promise<TimelineEventRecord[]> {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const [participantRows, linkRows] = await Promise.all([
      this.db.select({ eventId: timelineEventParticipants.eventId, value: timelineEventParticipants.userId })
        .from(timelineEventParticipants)
        .innerJoin(timelineEvents, eq(timelineEvents.id, timelineEventParticipants.eventId))
        .where(and(eq(timelineEvents.tenantId, tenantId), inArray(timelineEventParticipants.eventId, ids))),
      this.db.select({ eventId: timelineEventAlbumLinks.eventId, value: timelineEventAlbumLinks.url })
        .from(timelineEventAlbumLinks)
        .innerJoin(timelineEvents, eq(timelineEvents.id, timelineEventAlbumLinks.eventId))
        .where(and(eq(timelineEvents.tenantId, tenantId), inArray(timelineEventAlbumLinks.eventId, ids)))
        .orderBy(asc(timelineEventAlbumLinks.position)),
    ]);
    const participants = groupByEvent(participantRows);
    const links = groupByEvent(linkRows);
    return rows.map((row) => ({
      ...row,
      participantIds: participants.get(row.id) ?? [],
      albumLinks: links.get(row.id) ?? [],
    }));
  }

  async listEvents(tenantId: string, page: number, limit: number) {
    const where = eq(timelineEvents.tenantId, tenantId);
    const [rows, totals] = await Promise.all([
      this.db.select().from(timelineEvents).where(where)
        .orderBy(desc(timelineEvents.eventDate), asc(timelineEvents.id))
        .limit(limit).offset((page - 1) * limit),
      this.db.select({ total: count() }).from(timelineEvents).where(where),
    ]);
    return { items: await this.attachRelations(tenantId, rows), total: totals[0]?.total ?? 0, page, limit };
  }

  async findEvent(tenantId: string, eventId: string) {
    const rows = await this.db.select().from(timelineEvents)
      .where(and(eq(timelineEvents.id, eventId), eq(timelineEvents.tenantId, tenantId))).limit(1);
    return (await this.attachRelations(tenantId, rows))[0] ?? null;
  }

  createEvent(actorId: string, tenantId: string, { participantIds, albumLinks, ...input }: TimelineEventCreate) {
    return this.db.transaction(async (tx) => {
      const [event] = await tx.insert(timelineEvents).values({ ...input, tenantId, createdBy: actorId }).returning();
      await tx.insert(timelineEventParticipants).values(participantIds.map((userId) => ({ eventId: event.id, userId })));
      if (albumLinks.length) {
        await tx.insert(timelineEventAlbumLinks).values(
          albumLinks.map((url, position) => ({ eventId: event.id, url, position })),
        );
      }
      return { ...event, participantIds, albumLinks };
    });
  }

  updateEvent(tenantId: string, eventId: string, { participantIds, ...input }: TimelineEventUpdate) {
    return this.db.transaction(async (tx) => {
      const [event] = await tx.update(timelineEvents).set({ ...input, updatedAt: nowUtc() })
        .where(and(eq(timelineEvents.id, eventId), eq(timelineEvents.tenantId, tenantId))).returning();
      if (!event) return null;

      await tx.delete(timelineEventParticipants).where(eq(timelineEventParticipants.eventId, eventId));
      await tx.insert(timelineEventParticipants).values(participantIds.map((userId) => ({ eventId, userId })));
      const links = await tx.select({ url: timelineEventAlbumLinks.url }).from(timelineEventAlbumLinks)
        .where(eq(timelineEventAlbumLinks.eventId, eventId)).orderBy(asc(timelineEventAlbumLinks.position));
      return { ...event, participantIds, albumLinks: links.map(({ url }) => url) };
    });
  }
}
