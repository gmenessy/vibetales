import { NextResponse } from 'next/server';
import type { Comic } from '@/types';
import { getSessionFromRequest } from '@/lib/auth';
import { mutateDatabase } from '@/lib/storage/dataStore';
import { deleteMediaAsset } from '@/lib/storage/mediaStorage';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  try {
    const updates = (await request.json()) as Partial<Comic>;
    const { id } = await context.params;
    let updated: Comic | null = null;

    await mutateDatabase((db) => {
      const idx = db.comics.findIndex((c) => c.id === id);
      if (idx >= 0) {
        updated = { ...db.comics[idx], ...updates };
        db.comics[idx] = updated;
      }
    });

    if (!updated) {
      return NextResponse.json({ error: 'Comic nicht gefunden.' }, { status: 404 });
    }

    return NextResponse.json({ comic: updated });
  } catch {
    return NextResponse.json({ error: 'Comic konnte nicht aktualisiert werden.' }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  const { id } = await context.params;
  const mediaToDelete: string[] = [];

  await mutateDatabase((db) => {
    const target = db.comics.find((c) => c.id === id);
    if (target) {
      for (const panel of target.panels) {
        if (panel.imageUrl) mediaToDelete.push(panel.imageUrl);
      }
    }
    db.comics = db.comics.filter((c) => c.id !== id);
  });

  await Promise.all(mediaToDelete.map((url) => deleteMediaAsset(url)));
  return NextResponse.json({ ok: true });
}
