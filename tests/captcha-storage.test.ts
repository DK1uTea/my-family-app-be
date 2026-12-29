import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '@app/core/env';
import { StorageService } from '@app/third-party/storage.service';
import { CaptchaService } from '../apps/core/src/modules/auth/captcha.service';

afterEach(() => vi.unstubAllGlobals());

describe('CaptchaService', () => {
  it('allows the configured bypass during development', async () => {
    const service = new CaptchaService({ NODE_ENV: 'development', SKIP_CAPTCHA_VERIFICATION: true } as Env);
    await expect(service.verify(undefined)).resolves.toBe(true);
  });

  it('verifies the Google score in production even when the bypass flag is set', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ success: true, score: 0.4 }))
      .mockResolvedValueOnce(Response.json({ success: true, score: 0.5 }));
    vi.stubGlobal('fetch', fetch);
    const service = new CaptchaService({
      NODE_ENV: 'production', SKIP_CAPTCHA_VERIFICATION: true,
      RECAPTCHA_SECRET_KEY: 'test-captcha-key', CORE_GRPC_TIMEOUT_MS: 5000,
    } as Env);
    await expect(service.verify('captcha')).resolves.toBe(false);
    await expect(service.verify('captcha')).resolves.toBe(true);
    expect(fetch).toHaveBeenCalledWith('https://www.google.com/recaptcha/api/siteverify',
      expect.objectContaining({ method: 'POST', body: new URLSearchParams({ secret: 'test-captcha-key', response: 'captcha' }) }));
  });
});

describe('StorageService', () => {
  it('returns the storage configuration error with no configured bucket', async () => {
    await expect(new StorageService({} as Env).presignUpload('photo.png', 'family'))
      .rejects.toMatchObject({ response: { status: 503, error_code: 'STORAGE_NOT_CONFIGURED' } });
  });

  it('signs a tenant-scoped PUT URL for an R2 endpoint', async () => {
    const service = new StorageService({
      S3_BUCKET: 'family-media',
      S3_ENDPOINT: 'https://storage.example.test',
      S3_PUBLIC_BASE_URL: 'https://cdn.example.test/',
      S3_REGION: 'auto',
      S3_ACCESS_KEY_ID: 'test-access-key',
      S3_SECRET_ACCESS_KEY: 'test-secret-key',
      S3_FORCE_PATH_STYLE: true,
      S3_PRESIGNED_UPLOAD_TTL_SECONDS: 300,
    } as Env);
    try {
      const { key, presignedUrl, cdnUrl } = await service.presignUpload('Photo.PNG', 'family');
      const url = new URL(presignedUrl);
      expect(key).toMatch(/^uploads\/family\/.+\.png$/);
      expect(url.origin).toBe('https://storage.example.test');
      expect(url.pathname).toBe('/family-media/' + key);
      expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
      expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
      expect(cdnUrl).toBe('https://cdn.example.test/' + key);
    } finally {
      service.onApplicationShutdown();
    }
  });
});
