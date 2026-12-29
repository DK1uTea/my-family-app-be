import { Injectable } from '@nestjs/common';
import type { RpcMethod } from '@app/contracts';
import { CoreTransport } from '@app/core/access/core-transport';
import { CoreReadClient } from '@app/core/access/core-read.client';

@Injectable()
export class CoreWriteClient {
  constructor(readonly transport: CoreTransport, private readonly reads: CoreReadClient) {}

  async call<Request, Response>(method: RpcMethod<Request, Response>, input: Request, token?: string): Promise<Response> {
    try {
      return await this.transport.call(method, input, token);
    } finally {
      this.reads.invalidate();
    }
  }
}
