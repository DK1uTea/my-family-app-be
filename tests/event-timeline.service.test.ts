import { describe, expect, it, vi } from 'vitest';
import type { CurrentSession } from '@app/core';
import type { CoreReadClient } from '@app/core/access/core-read.client';
import type { EventTimelineRepository, TimelineEventRecord } from '@app/layer-data/features/event-timeline';
import { EventTimelineService } from '../apps/api/src/modules/event-timeline/event-timeline.service';

const participant = { id: 'user-1', firstName: 'One', lastName: 'Member', email: 'member@example.test' };
const current: CurrentSession = {
  token: 'access-token',
  actor: {
    userId: participant.id, email: participant.email, roleKey: 'adult', tenantId: 'family',
    permissionKeys: ['event-timeline.read'], expiresAtMs: 0,
  },
};

const event: TimelineEventRecord = {
  id: 'event', tenantId: 'family', title: 'Birthday', description: null, location: null, thumbnailLink: null,
  eventDate: '2026-12-29', createdBy: participant.id, createdAt: new Date(0), updatedAt: new Date(0),
  participantIds: [participant.id], albumLinks: ['https://drive.google.com/'],
};

function setup() {
  const repo = {
    listEvents: vi.fn<EventTimelineRepository['listEvents']>().mockResolvedValue({ items: [event], total: 1, page: 1, limit: 10 }),
    findEvent: vi.fn<EventTimelineRepository['findEvent']>(),
    createEvent: vi.fn<EventTimelineRepository['createEvent']>().mockResolvedValue(event),
    updateEvent: vi.fn<EventTimelineRepository['updateEvent']>(),
  };
  const listParticipantsByTenant = vi.fn().mockResolvedValue({ items: [participant] });
  const service = new EventTimelineService(repo, { listParticipantsByTenant } as unknown as CoreReadClient);
  return { service, repo, listParticipantsByTenant };
}

describe('EventTimelineService', () => {
  it('loads participant identities from Core for the authenticated tenant', async () => {
    const { service, repo, listParticipantsByTenant } = setup();
    const response = await service.listEvents(current, 1, 10);
    expect(response.items[0].participants).toEqual([{ ...participant, eventId: event.id }]);
    expect(listParticipantsByTenant).toHaveBeenCalledWith('family', current.token);
    expect(repo.listEvents).toHaveBeenCalledWith('family', 1, 10);
  });

  it('rejects participants outside the Core tenant roster before inserting', async () => {
    const { service, repo } = setup();
    const payload = {
      title: event.title, eventDate: event.eventDate, description: null, location: null, thumbnailLink: null,
      participantIds: ['another-family'], albumLinks: [],
    };
    await expect(service.createEvent(current, payload)).resolves.toEqual({ kind: 'participants_invalid' });
    expect(repo.createEvent).not.toHaveBeenCalled();
  });

  it('deduplicates selected participants and album links on creation', async () => {
    const { service, repo } = setup();
    const payload = {
      title: event.title, eventDate: event.eventDate, description: null, location: null, thumbnailLink: null,
      participantIds: [participant.id, participant.id], albumLinks: [...event.albumLinks, ...event.albumLinks],
    };
    await expect(service.createEvent(current, payload)).resolves.toMatchObject({
      kind: 'created', event: { participants: [participant] },
    });
    expect(repo.createEvent).toHaveBeenCalledWith(participant.id, 'family', {
      ...payload, participantIds: [participant.id], albumLinks: event.albumLinks,
    });
  });

  it('requires a tenant scope before reaching the repository', async () => {
    const { service, repo } = setup();
    await expect(service.listEvents({ ...current, actor: { ...current.actor, tenantId: undefined } }, 1, 10))
      .rejects.toMatchObject({ response: { error_code: 'EVENT_TIMELINE_TENANT_REQUIRED' } });
    expect(repo.listEvents).not.toHaveBeenCalled();
  });
});
