import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { paginationSchema } from '@app/contracts/dtos';
import {
  ApiError, CurrentUser, PermissionKey, RequirePermissions, ResponseMessage,
  ZodValidationPipe, paginate, requireTenantScope, type CurrentSession,
} from '@app/core';
import { ZodApiBody } from '../../common/openapi';
import { EventTimelineService } from './event-timeline.service';
import {
  createTimelineEventSchema, updateTimelineEventSchema, type CreateTimelineEventInput, type UpdateTimelineEventInput,
} from './event-timeline.validation';

const permissions = PermissionKey.EventTimeline;
const eventId = new ZodValidationPipe(z.uuid(), 'EVENT_TIMELINE_EVENT_NOT_FOUND', 404);
const pagination = new ZodValidationPipe(paginationSchema, 'EVENT_TIMELINE_PAGINATION_INVALID');

function eventPayload(input: UpdateTimelineEventInput) {
  return {
    ...input,
    description: input.description || null,
    location: input.location || null,
    thumbnailLink: input.thumbnailLink ?? null,
  };
}

@ApiTags('Event Timeline')
@ApiCookieAuth('accessToken')
@ApiBearerAuth()
@Controller('event-timeline')
export class EventTimelineController {
  constructor(private readonly events: EventTimelineService) {}

  @Get('events')
  @RequirePermissions(permissions.Read)
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async list(
    @CurrentUser() current: CurrentSession,
    @Query() query: unknown,
  ) {
    requireTenantScope(current.actor, 'EVENT_TIMELINE_TENANT_REQUIRED');
    const input = pagination.transform(query);
    return paginate(await this.events.listEvents(current, input.page, input.limit));
  }

  @Get('events/:id')
  @RequirePermissions(permissions.Read)
  async get(@CurrentUser() current: CurrentSession, @Param('id') id: string) {
    requireTenantScope(current.actor, 'EVENT_TIMELINE_TENANT_REQUIRED');
    const event = await this.events.getEvent(current, eventId.transform(id));
    if (!event) throw new ApiError(404, 'EVENT_TIMELINE_EVENT_NOT_FOUND');
    return { event };
  }

  @Post('events')
  @RequirePermissions(permissions.Create)
  @ZodApiBody(createTimelineEventSchema)
  async create(
    @CurrentUser() current: CurrentSession,
    @Body(new ZodValidationPipe(createTimelineEventSchema, 'EVENT_TIMELINE_EVENT_INVALID')) input: CreateTimelineEventInput,
  ) {
    const result = await this.events.createEvent(current, { ...eventPayload(input), albumLinks: input.albumLinks ?? [] });
    if (result.kind === 'participants_invalid') throw new ApiError(400, 'EVENT_TIMELINE_PARTICIPANTS_INVALID');
    return { event: result.event };
  }

  @Put('events/:id')
  @RequirePermissions(permissions.Edit)
  @ResponseMessage('Updated')
  @ZodApiBody(updateTimelineEventSchema)
  async update(
    @CurrentUser() current: CurrentSession,
    @Param('id', eventId) id: string,
    @Body(new ZodValidationPipe(updateTimelineEventSchema, 'EVENT_TIMELINE_EVENT_INVALID')) input: UpdateTimelineEventInput,
  ) {
    const result = await this.events.updateEvent(current, id, eventPayload(input));
    if (result.kind === 'not_found') throw new ApiError(404, 'EVENT_TIMELINE_EVENT_NOT_FOUND');
    if (result.kind === 'participants_invalid') throw new ApiError(400, 'EVENT_TIMELINE_PARTICIPANTS_INVALID');
    return { event: result.event };
  }

  @Get('participants')
  @RequirePermissions(permissions.Read)
  participants(@CurrentUser() current: CurrentSession) {
    return this.events.listParticipants(current);
  }
}
