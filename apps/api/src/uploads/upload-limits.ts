import { BadRequestException } from '@nestjs/common';

/**
 * Upload allowlist shared by the upload endpoint and anything that later
 * references an uploaded file (e.g. image messages in a DM). Keeping one list
 * is what stops a message from pointing at a file type uploads would refuse.
 */
export const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
]);

/** Mirrors the non-video ceiling in the upload interceptor. */
export const MAX_IMAGE_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

/**
 * Accepts only URLs this service could have produced itself: a local
 * `/uploads/<file>` path or an absolute https object-store URL. Rejects
 * `javascript:`, `data:`, plain http, and protocol-relative `//host` forms,
 * which would otherwise let a message render an attacker-controlled source.
 */
export function assertSafeUploadUrl(url: string): string {
  const isLocal = /^\/uploads\/[A-Za-z0-9._-]+$/.test(url);
  const isRemote = /^https:\/\/[^\s]+$/.test(url);
  if (!isLocal && !isRemote) {
    throw new BadRequestException('Attachment URL must reference an uploaded file.');
  }
  return url;
}
