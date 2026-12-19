import { NextResponse } from 'next/server';
import type { TweenProfile } from '@/types';
import { getSessionFromRequest } from '@/lib/auth';
import { mutateDatabase, readDatabase } from '@/lib/storage/dataStore';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  const db = await readDatabase();
  return NextResponse.json({ profiles: db.profiles });
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  try {
    const profile = (await request.json()) as TweenProfile;
    if (!profile?.id || !profile?.name?.trim()) {
      return NextResponse.json({ error: 'Ungültiges Profil.' }, { status: 400 });
    }

    await mutateDatabase((db) => {
      const idx = db.profiles.findIndex((p) => p.id === profile.id);
      if (idx >= 0) {
        db.profiles[idx] = profile;
      } else {
        db.profiles.push(profile);
      }
    });

    return NextResponse.json({ profile }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Profil konnte nicht gespeichert werden.' }, { status: 400 });
  }
}
