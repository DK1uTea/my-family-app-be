import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { coreGrpcOptions } from '@app/contracts';
import { getEnv } from '@app/core/env';
import { CoreExceptionFilter } from './common/rpc-errors';
import { CoreAppModule } from './core-app.module';

async function bootstrap() {
  const env = getEnv();
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(CoreAppModule, {
    transport: Transport.GRPC,
    options: coreGrpcOptions(env.CORE_GRPC_BIND_URL),
  });
  app.useGlobalFilters(new CoreExceptionFilter());
  app.enableShutdownHooks();
  await app.listen();
  new Logger('Core').log('gRPC listening on ' + env.CORE_GRPC_BIND_URL);
}

bootstrap().catch((error: unknown) => {
  new Logger('Core').error(error instanceof Error ? error.message : 'Core failed to start.');
  process.exitCode = 1;
});
