import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { mutateDatabase } from '@/lib/storage/dataStore';
import { deleteMediaAsset } from '@/lib/storage/mediaStorage';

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
    const profile = db.profiles.find((p) => p.id === id);
    if (profile?.avatarPreviewUrl) {
      mediaToDelete.push(profile.avatarPreviewUrl);
    }

    const removedComics = db.comics.filter((c) => c.profileId === id);
    for (const comic of removedComics) {
      for (const panel of comic.panels) {
        if (panel.imageUrl) mediaToDelete.push(panel.imageUrl);
      }
    }

    db.profiles = db.profiles.filter((p) => p.id !== id);
    db.comics = db.comics.filter((c) => c.profileId !== id);
  });

  await Promise.all(mediaToDelete.map((url) => deleteMediaAsset(url)));
  return NextResponse.json({ ok: true });
}
