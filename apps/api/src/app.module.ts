import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import {
  AccessPolicyGuard, CoreClientModule, EnvModule, HttpExceptionFilter, JwtAuthGuard, ResponseInterceptor,
} from '@app/core';
import { CoreGatewayModule } from './modules/core-gateway/core-gateway.module';
import { EventTimelineModule } from './modules/event-timeline/event-timeline.module';
import { HealthModule } from './modules/health/health.module';
import { StorageModule } from './modules/storage/storage.module';

@Module({
  imports: [EnvModule, CoreClientModule, CoreGatewayModule, EventTimelineModule, HealthModule, StorageModule],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AccessPolicyGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
