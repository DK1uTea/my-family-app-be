import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
import type { ZodUUID } from 'zod';
import type { CurrentSession, ZodValidationPipe } from '@app/core';
import { EventTimelineController } from '../apps/api/src/modules/event-timeline/event-timeline.controller';
import type { EventTimelineService } from '../apps/api/src/modules/event-timeline/event-timeline.service';
import {
  createTimelineEventSchema, updateTimelineEventSchema,
} from '../apps/api/src/modules/event-timeline/event-timeline.validation';

const participantId = '62410bf4-4283-490c-9629-37a7b35ddfd2';
const eventId = '3d97da86-2614-4340-979e-ff5ea8d971a5';
const eventInput = { title: 'Birthday', eventDate: '2026-12-29', participantIds: [participantId] };
const current: CurrentSession = {
  token: 'token',
  actor: {
    userId: participantId, email: 'member@example.test', roleKey: 'adult', tenantId: 'family',
    permissionKeys: ['event-timeline.read', 'event-timeline.create', 'event-timeline.edit'], expiresAtMs: 0,
  },
};

describe.each([
  ['create', createTimelineEventSchema],
  ['update', updateTimelineEventSchema],
] as const)('%s event validation', (_action, schema) => {
  it('rejects unknown fields', () => {
    expect(schema.safeParse({ ...eventInput, tenantId: 'other-family' }).success).toBe(false);
  });

  it('accepts only HTTPS thumbnail links and treats a blank link as absent', () => {
    expect(schema.parse({ ...eventInput, thumbnailLink: ' https://example.test/cover.jpg ' }).thumbnailLink)
      .toBe('https://example.test/cover.jpg');
    expect(schema.parse({ ...eventInput, thumbnailLink: ' ' }).thumbnailLink).toBeUndefined();
    expect(schema.safeParse({ ...eventInput, thumbnailLink: 'http://example.test/cover.jpg' }).success).toBe(false);
  });

  it('requires 1 to 100 UUIDs in participantIds', () => {
    expect(schema.safeParse(eventInput).success).toBe(true);
    expect(schema.safeParse({ ...eventInput, participantIds: Array(100).fill(participantId) }).success).toBe(true);
    expect(schema.safeParse({ ...eventInput, participantIds: Array(101).fill(participantId) }).success).toBe(false);
    expect(schema.safeParse({ ...eventInput, participantIds: [] }).success).toBe(false);
    expect(schema.safeParse({ ...eventInput, participantIds: ['invalid-uuid'] }).success).toBe(false);
  });
});

describe('album link validation', () => {
  const albumLinks = ['https://drive.google.com/drive/folders/album', 'https://docs.google.com/document/d/album'];

  it('allows HTTPS Google Drive and Docs links on creation', () => {
    expect(createTimelineEventSchema.parse({ ...eventInput, albumLinks }).albumLinks).toEqual(albumLinks);
  });

  it.each([
    'http://drive.google.com/drive/folders/album',
    'https://drive.google.com.example.test/album',
    'https://photos.google.com/album',
  ])('rejects an unsupported album link (%s)', (url) => {
    expect(createTimelineEventSchema.safeParse({ ...eventInput, albumLinks: [url] }).success).toBe(false);
  });

  it('rejects albumLinks during updates', () => {
    expect(updateTimelineEventSchema.safeParse({ ...eventInput, albumLinks }).success).toBe(false);
  });
});

describe('EventTimelineController', () => {
  const notFound = {
    status: 404, response: expect.objectContaining({ error_code: 'EVENT_TIMELINE_EVENT_NOT_FOUND' }),
  };
  const invalidParticipants = { status: 400, response: { error_code: 'EVENT_TIMELINE_PARTICIPANTS_INVALID' } };

  function setup() {
    const service = {
      createEvent: vi.fn<EventTimelineService['createEvent']>(),
      updateEvent: vi.fn<EventTimelineService['updateEvent']>(),
      getEvent: vi.fn<EventTimelineService['getEvent']>(),
      listEvents: vi.fn<EventTimelineService['listEvents']>(),
    };
    return { controller: new EventTimelineController(service as unknown as EventTimelineService), service };
  }

  it('rejects an invalid UUID and a missing event with 404 on get', async () => {
    const { controller, service } = setup();
    await expect(controller.get(current, 'bad-id')).rejects.toMatchObject(notFound);
    expect(service.getEvent).not.toHaveBeenCalled();
    service.getEvent.mockResolvedValue(null);
    await expect(controller.get(current, eventId)).rejects.toMatchObject(notFound);
    expect(service.getEvent).toHaveBeenCalledExactlyOnceWith(current, eventId);
  });

  it('applies a 404 UUID pipe to the update route parameter', () => {
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, EventTimelineController, 'update') as Record<string, {
      data?: string;
      pipes: ZodValidationPipe<ZodUUID>[];
    }>;
    const idArg = Object.values(args).find(({ data }) => data === 'id');
    expect(idArg?.pipes).toHaveLength(1);
    expect(() => idArg?.pipes[0].transform('bad-id')).toThrow(expect.objectContaining(notFound));
  });

  it('translates participant validation failures on create and update to 400', async () => {
    const { controller, service } = setup();
    service.createEvent.mockResolvedValue({ kind: 'participants_invalid' });
    service.updateEvent.mockResolvedValue({ kind: 'participants_invalid' });
    await expect(controller.create(current, eventInput)).rejects.toMatchObject(invalidParticipants);
    await expect(controller.update(current, eventId, eventInput)).rejects.toMatchObject(invalidParticipants);
  });

  it('translates a missing update target to 404', async () => {
    const { controller, service } = setup();
    service.updateEvent.mockResolvedValue({ kind: 'not_found' });
    await expect(controller.update(current, eventId, eventInput)).rejects.toMatchObject(notFound);
  });

  it.each([
    [{}, 1, 10, 5, false],
    [{ page: '2', limit: '20' }, 2, 20, 3, true],
  ] as const)('applies query defaults or parses supplied pagination (%j)', async (query, page, limit, totalPages, hasPrevPage) => {
    const { controller, service } = setup();
    service.listEvents.mockResolvedValue({ items: [], page, limit, total: 42 });
    await expect(controller.list(current, query)).resolves.toEqual({
      items: [], pagination: { page, limit, total: 42, totalPages, hasNextPage: true, hasPrevPage },
    });
    expect(service.listEvents).toHaveBeenCalledExactlyOnceWith(current, page, limit);
  });

  it.each([{ page: '0' }, { limit: '101' }])('returns 400 for invalid pagination (%j)', async (query) => {
    const { controller, service } = setup();
    await expect(controller.list(current, query)).rejects.toMatchObject({
      status: 400, response: { error_code: 'EVENT_TIMELINE_PAGINATION_INVALID' },
    });
    expect(service.listEvents).not.toHaveBeenCalled();
  });
});
