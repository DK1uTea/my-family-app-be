import { Module } from '@nestjs/common';
import { CoreClientModule } from '@app/core/access/core-client.module';
import { DatabaseModule } from '@app/third-party/database';
import { DrizzleEventTimelineRepository, EVENT_TIMELINE_REPOSITORY } from '@app/layer-data/features/event-timeline';
import { EventTimelineController } from './event-timeline.controller';
import { EventTimelineService } from './event-timeline.service';

@Module({
  imports: [CoreClientModule, DatabaseModule],
  controllers: [EventTimelineController],
  providers: [
    EventTimelineService,
    { provide: EVENT_TIMELINE_REPOSITORY, useClass: DrizzleEventTimelineRepository },
  ],
})
export class EventTimelineModule {}
