import { BadRequestException, Controller, Post, UseInterceptors, Optional, Inject } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UploadedFile } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { memoryStorage } from 'multer';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { StorageService } from '../storage/storage.service';
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_FILE_SIZE } from './upload-limits';

const ALLOWED_MIME = new Set([
  ...ALLOWED_IMAGE_MIME,
  'application/pdf',
]);

// Creator profile media (CRE-02): short VODs use the same pipeline but a
// larger ceiling — raise here when moving to MinIO/S3 storage.
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const MAX_VIDEO_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

const MAX_FILE_SIZE = MAX_IMAGE_FILE_SIZE;

export function uploadsDir(): string {
  const dir = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Public upload endpoint (restricted by MIME + size). It must stay open for
 * pre-auth flows such as model registration govt-ID upload; in production
 * front it with a rate limiter / captcha.
 *
 * STORAGE_DRIVER controls where files end up:
 *  - local (default): disk under UPLOAD_DIR, served statically at /uploads/<key>.
 *  - s3: forwarded to an S3-compatible store (MinIO in dev, real S3 later);
 *    the response URL points at the object store.
 */
@Controller('uploads')
export class UploadsController {
  constructor(
    private readonly config: ConfigService,
    @Optional() @Inject(StorageService) private readonly storage?: StorageService,
  ) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_VIDEO_FILE_SIZE },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_VIDEO_MIME.has(file.mimetype)) {
          cb(null, true);
          return;
        }
        if (!ALLOWED_MIME.has(file.mimetype)) {
          cb(
            new BadRequestException(
              'Only JPEG, PNG, WEBP, HEIC images, PDF, MP4/WEBM/MOV video files are allowed.',
            ),
            false,
          );
          return;
        }
        // Non-video media keeps the tighter image/PDF ceiling.
        if (file.size > MAX_FILE_SIZE) {
          cb(new BadRequestException('File exceeds the 10 MB limit for images and PDFs.'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded. Send multipart/form-data with a "file" field.');
    }
    const key = `${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    const driver = (this.config.get<string>('STORAGE_DRIVER') ?? 'local').toLowerCase();

    if (driver === 's3') {
      if (!this.storage) {
        throw new BadRequestException('Storage driver misconfigured.');
      }
      const url = await this.storage.putKey(key, {
        buffer: file.buffer,
        size: file.size,
        mimetype: file.mimetype,
      });
      return { url, size: file.size, mime: file.mimetype };
    }

    await writeFile(join(uploadsDir(), key), file.buffer);
    return { url: `/uploads/${key}`, size: file.size, mime: file.mimetype };
  }
}
