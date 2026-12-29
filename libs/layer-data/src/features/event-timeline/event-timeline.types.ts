import type { TimelineEvent } from '@app/schema';

export type TimelineEventCreate = {
  title: string;
  eventDate: string;
  description: string | null;
  location: string | null;
  participantIds: string[];
  thumbnailLink: string | null;
  albumLinks: string[];
};

export type TimelineEventUpdate = Omit<TimelineEventCreate, 'albumLinks'>;
export type TimelineEventRecord = TimelineEvent & { participantIds: string[]; albumLinks: string[] };

export type TimelineEventPage = {
  items: TimelineEventRecord[];
  total: number;
  page: number;
  limit: number;
};
