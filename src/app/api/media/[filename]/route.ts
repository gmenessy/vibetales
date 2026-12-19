import { NextResponse } from 'next/server';
import { isValidMediaFilename, readMediaAsset } from '@/lib/storage/mediaStorage';

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!isValidMediaFilename(filename)) {
    return NextResponse.json({ error: 'Ungültiger Dateiname.' }, { status: 400 });
  }

  const asset = await readMediaAsset(filename);
  if (!asset) {
    return NextResponse.json({ error: 'Bild nicht gefunden.' }, { status: 404 });
  }

  return new Response(new Uint8Array(asset.buffer), {
    status: 200,
    headers: {
      'Content-Type': asset.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
