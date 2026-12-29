/* eslint-disable @typescript-eslint/no-require-imports */
const { Client, credentials } = require('@grpc/grpc-js');

const url = process.env.CORE_GRPC_URL || '127.0.0.1:50051';
const client = new Client(url, credentials.createInsecure());
client.waitForReady(Date.now() + 15_000, (error) => {
  client.close();
  if (error) {
    console.error('Core gRPC was unavailable at ' + url);
    process.exitCode = 1;
  }
});
