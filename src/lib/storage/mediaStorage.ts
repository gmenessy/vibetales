import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getDataDir } from './dataStore';

export type StorageProviderMode = 'local' | 's3';

export interface MediaStorageConfig {
  mode: StorageProviderMode;
  s3Endpoint?: string;
  s3Region: string;
  s3Bucket?: string;
  s3AccessKeyId?: string;
  s3SecretAccessKey?: string;
  s3PublicUrl?: string;
  s3ForcePathStyle: boolean;
}

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

export function getMediaStorageConfig(
  env: Record<string, string | undefined> = process.env
): MediaStorageConfig {
  const explicitMode = (env.STORAGE_PROVIDER || '').trim().toLowerCase();
  const hasS3Creds = Boolean(
    env.S3_BUCKET?.trim() &&
      env.S3_ACCESS_KEY_ID?.trim() &&
      env.S3_SECRET_ACCESS_KEY?.trim()
  );

  const mode: StorageProviderMode =
    explicitMode === 's3' || (explicitMode !== 'local' && hasS3Creds)
      ? 's3'
      : 'local';

  return {
    mode,
    s3Endpoint: env.S3_ENDPOINT?.trim() || undefined,
    s3Region: env.S3_REGION?.trim() || 'auto',
    s3Bucket: env.S3_BUCKET?.trim() || undefined,
    s3AccessKeyId: env.S3_ACCESS_KEY_ID?.trim() || undefined,
    s3SecretAccessKey: env.S3_SECRET_ACCESS_KEY?.trim() || undefined,
    s3PublicUrl: env.S3_PUBLIC_URL?.trim()?.replace(/\/+$/, '') || undefined,
    s3ForcePathStyle: (env.S3_FORCE_PATH_STYLE || 'true').toLowerCase() !== 'false',
  };
}

function getMediaDir(): string {
  return path.join(getDataDir(), 'media');
}

function createS3Client(config: MediaStorageConfig): S3Client {
  return new S3Client({
    region: config.s3Region,
    endpoint: config.s3Endpoint,
    forcePathStyle: config.s3ForcePathStyle,
    credentials:
      config.s3AccessKeyId && config.s3SecretAccessKey
        ? {
            accessKeyId: config.s3AccessKeyId,
            secretAccessKey: config.s3SecretAccessKey,
          }
        : undefined,
  });
}

function decodeImageInput(
  input: string
): { buffer: Buffer; contentType: string; ext: string } | null {
  if (input.startsWith('data:image/svg+xml;charset=utf-8,')) {
    const svgText = decodeURIComponent(
      input.slice('data:image/svg+xml;charset=utf-8,'.length)
    );
    return {
      buffer: Buffer.from(svgText, 'utf-8'),
      contentType: 'image/svg+xml; charset=utf-8',
      ext: 'svg',
    };
  }

  const base64Match = input.match(/^data:(image\/(png|jpeg|jpg|webp|svg\+xml));base64,(.+)$/);
  if (base64Match) {
    const mime = base64Match[1];
    const subtype = base64Match[2];
    const ext = subtype === 'jpeg' ? 'jpg' : subtype === 'svg+xml' ? 'svg' : subtype;
    return {
      buffer: Buffer.from(base64Match[3], 'base64'),
      contentType: mime,
      ext,
    };
  }

  return null;
}

export function getContentTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  return 'application/octet-stream';
}

export function isValidMediaFilename(filename: string): boolean {
  return (
    filename.length > 0 &&
    filename.length <= 160 &&
    SAFE_FILENAME_REGEX.test(filename) &&
    !filename.includes('..')
  );
}

/**
 * Persist an image (data URL or remote URL) to local Docker volume or S3-compatible storage.
 * Returns a stable URL (/api/media/<file> or S3 public URL).
 */
export async function saveImageAsset(
  imageUrlOrDataUrl: string,
  prefix: string = 'panel',
  config: MediaStorageConfig = getMediaStorageConfig()
): Promise<string> {
  // Already persisted locally
  if (imageUrlOrDataUrl.startsWith('/api/media/')) {
    return imageUrlOrDataUrl;
  }

  let decoded = decodeImageInput(imageUrlOrDataUrl);

  // If external HTTPS URL (e.g. from OpenRouter), download once so it never expires and is CORS-safe
  if (!decoded && imageUrlOrDataUrl.startsWith('https://')) {
    try {
      const resp = await fetch(imageUrlOrDataUrl, { signal: AbortSignal.timeout(20000) });
      if (resp.ok) {
        const contentType = resp.headers.get('content-type') || 'image/png';
        const arrBuf = await resp.arrayBuffer();
        const ext = contentType.includes('webp')
          ? 'webp'
          : contentType.includes('jpeg') || contentType.includes('jpg')
          ? 'jpg'
          : 'png';
        decoded = { buffer: Buffer.from(arrBuf), contentType, ext };
      }
    } catch (error) {
      console.warn('[MediaStorage] Could not mirror external image URL, keeping original:', error);
      return imageUrlOrDataUrl;
    }
  }

  if (!decoded) {
    return imageUrlOrDataUrl;
  }

  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'asset';
  const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${decoded.ext}`;

  if (config.mode === 's3' && config.s3Bucket) {
    const client = createS3Client(config);
    await client.send(
      new PutObjectCommand({
        Bucket: config.s3Bucket,
        Key: filename,
        Body: decoded.buffer,
        ContentType: decoded.contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    if (config.s3PublicUrl) {
      return `${config.s3PublicUrl}/${filename}`;
    }
    return `/api/media/${filename}`;
  }

  // Default: local persistent volume
  const mediaDir = getMediaDir();
  await fs.mkdir(mediaDir, { recursive: true });
  await fs.writeFile(path.join(mediaDir, filename), decoded.buffer);
  return `/api/media/${filename}`;
}

/**
 * Read a persisted media file from local volume or S3 (when S3_PUBLIC_URL is not used).
 */
export async function readMediaAsset(
  filename: string,
  config: MediaStorageConfig = getMediaStorageConfig()
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!isValidMediaFilename(filename)) {
    return null;
  }

  if (config.mode === 's3' && config.s3Bucket) {
    try {
      const client = createS3Client(config);
      const res = await client.send(
        new GetObjectCommand({
          Bucket: config.s3Bucket,
          Key: filename,
        })
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        buffer: Buffer.from(bytes),
        contentType: res.ContentType || getContentTypeFromFilename(filename),
      };
    } catch {
      return null;
    }
  }

  try {
    const filePath = path.join(getMediaDir(), filename);
    const buffer = await fs.readFile(filePath);
    return {
      buffer,
      contentType: getContentTypeFromFilename(filename),
    };
  } catch {
    return null;
  }
}

/**
 * Delete a media asset when its comic or profile is deleted.
 */
export async function deleteMediaAsset(
  mediaUrl: string,
  config: MediaStorageConfig = getMediaStorageConfig()
): Promise<void> {
  let filename: string | null = null;

  if (mediaUrl.startsWith('/api/media/')) {
    filename = mediaUrl.slice('/api/media/'.length);
  } else if (config.s3PublicUrl && mediaUrl.startsWith(`${config.s3PublicUrl}/`)) {
    filename = mediaUrl.slice(config.s3PublicUrl.length + 1);
  }

  if (!filename || !isValidMediaFilename(filename)) {
    return;
  }

  if (config.mode === 's3' && config.s3Bucket) {
    try {
      const client = createS3Client(config);
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.s3Bucket,
          Key: filename,
        })
      );
    } catch {
      // Ignore already-deleted objects
    }
    return;
  }

  try {
    await fs.unlink(path.join(getMediaDir(), filename));
  } catch {
    // Ignore missing files
  }
}
