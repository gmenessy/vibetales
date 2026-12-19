import { NextResponse } from 'next/server';
import {
  createSessionToken,
  getSessionFromRequest,
  isUserInvited,
  SESSION_COOKIE_NAME,
  verifyAccessCode,
} from '@/lib/auth';
import { getBudgetSummary } from '@/lib/budget';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const budget = session.authenticated
    ? await getBudgetSummary(session.userId)
    : null;

  return NextResponse.json({
    session,
    budget,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { accessCode?: string; displayName?: string };
    const displayName = (body.displayName || '').trim();
    const accessCode = body.accessCode || '';

    if (displayName.length < 2) {
      return NextResponse.json(
        { error: 'Bitte gib deinen Namen ein (mindestens 2 Zeichen).' },
        { status: 400 }
      );
    }

    if (!verifyAccessCode(accessCode)) {
      return NextResponse.json(
        { error: 'Der Einladungscode ist leider nicht korrekt.' },
        { status: 401 }
      );
    }

    if (!isUserInvited(displayName)) {
      return NextResponse.json(
        { error: 'Dieser Name steht nicht auf der Einladungsliste.' },
        { status: 403 }
      );
    }

    const token = createSessionToken(displayName);
    const session = getSessionFromRequest(
      new Request(request.url, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
      })
    );
    const budget = await getBudgetSummary(session.userId);

    const response = NextResponse.json({ session, budget });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 90, // 90 Tage
    });

    return response;
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
