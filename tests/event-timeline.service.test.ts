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

const eventDetails = {
  id: 'event', title: 'Birthday', description: null, location: null, thumbnailLink: null,
  eventDate: '2026-12-29', createdBy: participant.id, createdAt: new Date(0), updatedAt: new Date(0),
  albumLinks: ['https://drive.google.com/'],
};
const event: TimelineEventRecord = { ...eventDetails, tenantId: 'family', participantIds: [participant.id] };
const expectedEvent = { ...eventDetails, participants: [{ ...participant, eventId: event.id }] };
const updatePayload = {
  title: 'Updated birthday', eventDate: event.eventDate, description: null, location: null, thumbnailLink: null,
  participantIds: [participant.id],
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
    expect(response.items).toEqual([expectedEvent]);
    expect(listParticipantsByTenant).toHaveBeenCalledWith('family', current.token);
    expect(repo.listEvents).toHaveBeenCalledWith('family', 1, 10);
  });

  it('loads a single event and its participants in the current tenant', async () => {
    const { service, repo, listParticipantsByTenant } = setup();
    repo.findEvent.mockResolvedValue(event);
    await expect(service.getEvent(current, event.id)).resolves.toEqual(expectedEvent);
    expect(repo.findEvent).toHaveBeenCalledExactlyOnceWith('family', event.id);
    expect(listParticipantsByTenant).toHaveBeenCalledExactlyOnceWith('family', current.token);
  });

  it('returns null for an event outside the current tenant without loading the roster', async () => {
    const { service, repo, listParticipantsByTenant } = setup();
    repo.findEvent.mockResolvedValue(null);
    await expect(service.getEvent(current, event.id)).resolves.toBeNull();
    expect(repo.findEvent).toHaveBeenCalledExactlyOnceWith('family', event.id);
    expect(listParticipantsByTenant).not.toHaveBeenCalled();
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
    await expect(service.createEvent(current, payload)).resolves.toEqual({
      kind: 'created', event: expectedEvent,
    });
    expect(repo.createEvent).toHaveBeenCalledWith(participant.id, 'family', {
      ...payload, participantIds: [participant.id], albumLinks: event.albumLinks,
    });
  });

  it('updates within the tenant and returns the shared event response shape', async () => {
    const { service, repo } = setup();
    repo.updateEvent.mockResolvedValue({ ...event, ...updatePayload });
    const payload = { ...updatePayload, participantIds: [participant.id, participant.id] };
    await expect(service.updateEvent(current, event.id, payload)).resolves.toEqual({
      kind: 'updated', event: { ...expectedEvent, title: updatePayload.title },
    });
    expect(repo.updateEvent).toHaveBeenCalledExactlyOnceWith('family', event.id, updatePayload);
  });

  it('reports not_found for a missing event with valid participants', async () => {
    const { service, repo } = setup();
    repo.updateEvent.mockResolvedValue(null);
    await expect(service.updateEvent(current, event.id, updatePayload)).resolves.toEqual({ kind: 'not_found' });
    expect(repo.updateEvent).toHaveBeenCalledExactlyOnceWith('family', event.id, updatePayload);
  });

  it.each([
    ['participants_invalid', event],
    ['not_found', null],
  ] as const)('reports %s when participants are outside the tenant and rejects the write', async (kind, existing) => {
    const { service, repo } = setup();
    repo.findEvent.mockResolvedValue(existing);
    const payload = { ...updatePayload, participantIds: ['another-family'] };
    await expect(service.updateEvent(current, event.id, payload)).resolves.toEqual({ kind });
    expect(repo.findEvent).toHaveBeenCalledExactlyOnceWith('family', event.id);
    expect(repo.updateEvent).not.toHaveBeenCalled();
  });

  it('requires a tenant scope before reaching the repository', async () => {
    const { service, repo, listParticipantsByTenant } = setup();
    const unscoped = { ...current, actor: { ...current.actor, tenantId: undefined } };
    const error = { status: 403, response: expect.objectContaining({ error_code: 'EVENT_TIMELINE_TENANT_REQUIRED' }) };
    await expect(service.listEvents(unscoped, 1, 10)).rejects.toMatchObject(error);
    await expect(service.getEvent(unscoped, event.id)).rejects.toMatchObject(error);
    await expect(service.createEvent(unscoped, { ...updatePayload, albumLinks: [] })).rejects.toMatchObject(error);
    await expect(service.updateEvent(unscoped, event.id, updatePayload)).rejects.toMatchObject(error);
    expect(() => service.listParticipants(unscoped)).toThrow(expect.objectContaining(error));
    expect(repo.listEvents).not.toHaveBeenCalled();
    expect(repo.findEvent).not.toHaveBeenCalled();
    expect(repo.createEvent).not.toHaveBeenCalled();
    expect(repo.updateEvent).not.toHaveBeenCalled();
    expect(listParticipantsByTenant).not.toHaveBeenCalled();
  });
});
