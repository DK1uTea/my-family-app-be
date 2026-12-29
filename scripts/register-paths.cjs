/* eslint-disable @typescript-eslint/no-require-imports */
const path = require('node:path');
const { register } = require('tsconfig-paths');
const { compilerOptions } = require('../tsconfig.json');

const app = process.argv[1]?.match(/[\\/]dist[\\/](core|api)[\\/]/)?.[1];
if (!app) throw new Error('Expected a built Core or API entry point.');
register({
  baseUrl: path.resolve(__dirname, '..', 'dist', app),
  paths: compilerOptions.paths,
});
