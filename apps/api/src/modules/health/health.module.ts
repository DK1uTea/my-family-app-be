import { Controller, Get, Header, Inject, Module, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import type { Response } from 'express';
import { Public, RawResponse } from '@app/core';
import { DATABASE, DatabaseModule, type Database } from '@app/third-party/database';

@ApiTags('Health')
@Public()
@RawResponse()
@Controller('health')
class HealthController {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  @Get()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  alive() {
    return 'ok';
  }

  @Get('database')
  @Header('Cache-Control', 'no-store')
  async database(@Res({ passthrough: true }) response: Response) {
    try {
      await this.db.execute(sql`select 1`);
      return { status: 'ok' };
    } catch {
      response.status(503);
      return { status: 'unavailable', message: 'DATABASE_UNAVAILABLE', error_code: 'DATABASE_UNAVAILABLE' };
    }
  }
}

@Module({ imports: [DatabaseModule], controllers: [HealthController] })
export class HealthModule {}
