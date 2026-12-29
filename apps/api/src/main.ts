import 'reflect-metadata';
import { Logger, RequestMethod } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { getEnv } from '@app/core/env';
import { AppModule } from './app.module';

async function bootstrap() {
  const env = getEnv();
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use(cookieParser());
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  app.setGlobalPrefix('api/v1', { exclude: [{ path: 'health', method: RequestMethod.GET }] });

  if (env.NODE_ENV !== 'production' || env.API_DOCS_ENABLED) {
    const config = new DocumentBuilder()
      .setTitle('My Family API')
      .setVersion('1')
      .addBearerAuth()
      .addCookieAuth('accessToken', { type: 'apiKey', in: 'cookie' }, 'accessToken')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(env.PORT, '0.0.0.0');
  new Logger('API').log('HTTP listening on port ' + env.PORT);
}

bootstrap().catch((error: unknown) => {
  new Logger('API').error(error instanceof Error ? error.message : 'API failed to start.');
  process.exitCode = 1;
});
