import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3mini } from 's3mini';

export interface StoredFile {
  size: number;
  mime: string;
  buffer: Buffer;
}

/**
 * Unified file storage behind two drivers:
 *
 *  - local (default): files land on disk under UPLOAD_DIR and are served
 *    statically at /uploads/<key>.
 *  - s3: any S3-compatible object store via s3mini (MinIO in dev, real AWS
 *    S3 / R2 later). Point S3_ENDPOINT at the MinIO host; when migrating to
 *    real S3 change the endpoint/credentials and region only.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: 'local' | 's3';
  private s3: S3mini | null = null;
  private publicBase = '';

  constructor(private readonly config: ConfigService) {
    const driver = (this.config.get<string>('STORAGE_DRIVER') ?? 'local').toLowerCase();
    this.driver = driver === 's3' ? 's3' : 'local';
  }

  onModuleInit() {
    if (this.driver !== 's3') return;
    const region = this.config.get<string>('S3_REGION') ?? 'auto';
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY');
    const bucket = this.config.get<string>('S3_BUCKET') ?? 'friendlive-media';
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    this.publicBase = ((this.config.get<string>('S3_PUBLIC_BASE_URL') ?? endpoint ?? '').replace(/\/$/, '') +
      `/${bucket}`.replace(/\/+$/, '/'));

    if (!accessKeyId || !secretAccessKey) {
      throw new Error('STORAGE_DRIVER=s3 requires S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.');
    }
    if (!endpoint) {
      throw new Error('STORAGE_DRIVER=s3 requires S3_ENDPOINT.');
    }
    // s3mini expects the bucket in the endpoint (path-style) or subdomain.
    const endpointWithBucket = endpoint.includes(bucket) ? endpoint : `${endpoint.replace(/\/$/, '')}/${bucket}`;

    this.s3 = new S3mini({
      accessKeyId,
      secretAccessKey,
      endpoint: endpointWithBucket,
      region,
    });
    this.logger.log(`Storage driver: s3 (bucket=${bucket}, endpoint=${endpoint})`);
  }

  /** Stores the file and returns the public URL it is reachable at. */
  async putKey(key: string, file: { buffer: Buffer; mimetype: string; size?: number }): Promise<string> {
    if (!this.s3) {
      throw new Error('putKey is only available with the s3 storage driver.');
    }
    await this.s3.putAnyObject(key, file.buffer, file.mimetype);
    return `${this.publicBase}/${key}`;
  }
}
