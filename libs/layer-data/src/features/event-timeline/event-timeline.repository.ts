import type {
  TimelineEventCreate, TimelineEventPage, TimelineEventRecord, TimelineEventUpdate,
} from './event-timeline.types';

export const EVENT_TIMELINE_REPOSITORY = Symbol('EVENT_TIMELINE_REPOSITORY');

export interface EventTimelineRepository {
  listEvents(tenantId: string, page: number, limit: number): Promise<TimelineEventPage>;
  findEvent(tenantId: string, eventId: string): Promise<TimelineEventRecord | null>;
  createEvent(actorId: string, tenantId: string, input: TimelineEventCreate): Promise<TimelineEventRecord>;
  updateEvent(tenantId: string, eventId: string, input: TimelineEventUpdate): Promise<TimelineEventRecord | null>;
}
