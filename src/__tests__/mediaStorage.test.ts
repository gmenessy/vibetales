import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  deleteMediaAsset,
  isValidMediaFilename,
  readMediaAsset,
  saveImageAsset,
} from '@/lib/storage/mediaStorage';

describe('mediaStorage (local volume & filename safety)', () => {
  let tmpDir: string;
  let originalDataDir: string | undefined;

  beforeEach(async () => {
    originalDataDir = process.env.DATA_DIR;
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vibetales-media-'));
    process.env.DATA_DIR = tmpDir;
  });

  afterEach(async () => {
    if (originalDataDir === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = originalDataDir;
    }
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('rejects path traversal filenames', () => {
    expect(isValidMediaFilename('../secret.env')).toBe(false);
    expect(isValidMediaFilename('nested/file.png')).toBe(false);
    expect(isValidMediaFilename('panel-123.png')).toBe(true);
  });

  it('persists, reads, and deletes SVG/PNG media assets locally', async () => {
    const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg></svg>')}`;
    const savedUrl = await saveImageAsset(svgDataUrl, 'panel-1', {
      mode: 'local',
      s3Region: 'auto',
      s3ForcePathStyle: true,
    });

    expect(savedUrl.startsWith('/api/media/panel-1-')).toBe(true);
    const filename = savedUrl.replace('/api/media/', '');

    const loaded = await readMediaAsset(filename, {
      mode: 'local',
      s3Region: 'auto',
      s3ForcePathStyle: true,
    });
    expect(loaded).not.toBeNull();
    expect(loaded?.buffer.toString('utf-8')).toBe('<svg></svg>');

    await deleteMediaAsset(savedUrl, {
      mode: 'local',
      s3Region: 'auto',
      s3ForcePathStyle: true,
    });
    const afterDelete = await readMediaAsset(filename, {
      mode: 'local',
      s3Region: 'auto',
      s3ForcePathStyle: true,
    });
    expect(afterDelete).toBeNull();
  });
});
