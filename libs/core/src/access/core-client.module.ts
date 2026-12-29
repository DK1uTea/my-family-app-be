import { Global, Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { coreGrpcOptions } from '@app/contracts';
import { ENV, EnvModule, type Env } from '../env';
import { CORE_TRANSPORT, CoreTransport } from './core-transport';
import { CoreReadClient } from './core-read.client';

@Global()
@Module({
  imports: [
    ClientsModule.registerAsync([{
      name: CORE_TRANSPORT,
      imports: [EnvModule],
      inject: [ENV],
      useFactory: (env: Env) => ({ transport: Transport.GRPC, options: coreGrpcOptions(env.CORE_GRPC_URL) }),
    }]),
  ],
  providers: [CoreTransport, CoreReadClient],
  exports: [CoreTransport, CoreReadClient],
})
export class CoreClientModule {}
