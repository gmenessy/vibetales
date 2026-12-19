import { NextResponse } from 'next/server';
import type { Comic } from '@/types';
import { getSessionFromRequest } from '@/lib/auth';
import { mutateDatabase, readDatabase } from '@/lib/storage/dataStore';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  const db = await readDatabase();
  return NextResponse.json({ comics: db.comics });
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  try {
    const comic = (await request.json()) as Comic;
    if (!comic?.id || !comic?.profileId) {
      return NextResponse.json({ error: 'Ungültiger Comic.' }, { status: 400 });
    }

    await mutateDatabase((db) => {
      const idx = db.comics.findIndex((c) => c.id === comic.id);
      if (idx >= 0) {
        db.comics[idx] = comic;
      } else {
        db.comics.unshift(comic);
      }
    });

    return NextResponse.json({ comic }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Comic konnte nicht gespeichert werden.' }, { status: 400 });
  }
}
