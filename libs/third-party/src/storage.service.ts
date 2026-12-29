import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ENV, type Env } from '@app/core/env';
import { ApiError } from '@app/core/http/api-error';

@Injectable()
export class StorageService implements OnApplicationShutdown {
  private readonly client?: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    const { S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT, S3_REGION, S3_FORCE_PATH_STYLE } = env;
    if (S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY && (S3_ENDPOINT || S3_REGION !== 'auto')) {
      this.client = new S3Client({
        region: S3_REGION,
        endpoint: S3_ENDPOINT,
        forcePathStyle: S3_FORCE_PATH_STYLE,
        credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
        requestChecksumCalculation: 'WHEN_REQUIRED',
      });
    }
  }

  async presignUpload(filename: string, scope: string) {
    if (!this.client) throw new ApiError(503, 'STORAGE_NOT_CONFIGURED');
    const extension = extname(filename);
    const suffix = /^\.[a-z\d]{1,12}$/i.test(extension) ? extension.toLowerCase() : '';
    const key = `uploads/${encodeURIComponent(scope)}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}${suffix}`;
    const presignedUrl = await getSignedUrl(this.client, new PutObjectCommand({
      Bucket: this.env.S3_BUCKET,
      Key: key,
    }), { expiresIn: this.env.S3_PRESIGNED_UPLOAD_TTL_SECONDS });
    const baseUrl = this.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, '') ??
      this.awsPublicBaseUrl();
    return { key, presignedUrl, cdnUrl: baseUrl ? `${baseUrl}/${key}` : null };
  }

  private awsPublicBaseUrl() {
    if (this.env.S3_ENDPOINT) return undefined;
    return `https://${this.env.S3_BUCKET}.s3.${this.env.S3_REGION}.amazonaws.com`;
  }

  onApplicationShutdown() {
    this.client?.destroy();
  }
}
