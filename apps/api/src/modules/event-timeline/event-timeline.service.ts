import { Inject, Injectable } from '@nestjs/common';
import type { TimelineParticipant } from '@app/contracts';
import { CoreReadClient } from '@app/core/access/core-read.client';
import type { CurrentSession } from '@app/core/access/access.decorators';
import { requireTenantScope } from '@app/core/access/tenant-scope.util';
import {
  EVENT_TIMELINE_REPOSITORY, type EventTimelineRepository,
  type TimelineEventCreate, type TimelineEventRecord, type TimelineEventUpdate,
} from '@app/layer-data/features/event-timeline';

function selectParticipants(ids: string[], roster: TimelineParticipant[]) {
  const selected = new Set(ids);
  return roster.filter((participant) => selected.has(participant.id));
}

function toReadEvent({ tenantId: _tenantId, participantIds, ...event }: TimelineEventRecord, roster: TimelineParticipant[]) {
  return {
    ...event,
    participants: selectParticipants(participantIds, roster).map((participant) => ({ ...participant, eventId: event.id })),
  };
}

function toWrittenEvent({ participantIds, ...event }: TimelineEventRecord, roster: TimelineParticipant[]) {
  return { ...event, participants: selectParticipants(participantIds, roster) };
}

@Injectable()
export class EventTimelineService {
  constructor(
    @Inject(EVENT_TIMELINE_REPOSITORY) private readonly repo: EventTimelineRepository,
    private readonly core: CoreReadClient,
  ) {}

  private tenantId(current: CurrentSession) {
    return requireTenantScope(current.actor, 'EVENT_TIMELINE_TENANT_REQUIRED');
  }

  listParticipants(current: CurrentSession) {
    return this.core.listParticipantsByTenant(this.tenantId(current), current.token);
  }

  async listEvents(current: CurrentSession, page: number, limit: number) {
    const result = await this.repo.listEvents(this.tenantId(current), page, limit);
    const roster = result.items.some((event) => event.participantIds.length) ? (await this.listParticipants(current)).items : [];
    return { ...result, items: result.items.map((event) => toReadEvent(event, roster)) };
  }

  async getEvent(current: CurrentSession, eventId: string) {
    const event = await this.repo.findEvent(this.tenantId(current), eventId);
    if (!event) return null;
    const roster = event.participantIds.length ? (await this.listParticipants(current)).items : [];
    return toReadEvent(event, roster);
  }

  async createEvent(current: CurrentSession, payload: TimelineEventCreate) {
    const tenantId = this.tenantId(current);
    const participantIds = [...new Set(payload.participantIds)];
    const { items } = await this.listParticipants(current);
    if (selectParticipants(participantIds, items).length !== participantIds.length) {
      return { kind: 'participants_invalid' } as const;
    }
    const event = await this.repo.createEvent(current.actor.userId, tenantId, {
      ...payload,
      participantIds,
      albumLinks: [...new Set(payload.albumLinks)],
    });
    return { kind: 'created', event: toWrittenEvent(event, items) } as const;
  }

  async updateEvent(current: CurrentSession, eventId: string, payload: TimelineEventUpdate) {
    const tenantId = this.tenantId(current);
    const participantIds = [...new Set(payload.participantIds)];
    const { items } = await this.listParticipants(current);
    if (selectParticipants(participantIds, items).length !== participantIds.length) {
      const existing = await this.repo.findEvent(tenantId, eventId);
      return { kind: existing ? 'participants_invalid' : 'not_found' } as const;
    }
    const event = await this.repo.updateEvent(tenantId, eventId, { ...payload, participantIds });
    if (!event) return { kind: 'not_found' } as const;
    return { kind: 'updated', event: toWrittenEvent(event, items) } as const;
  }
}
