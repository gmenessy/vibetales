import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getBudgetSummary } from '@/lib/budget';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session.authenticated) {
    return NextResponse.json({ error: 'Nicht angemeldet.' }, { status: 401 });
  }

  const budget = await getBudgetSummary(session.userId);
  return NextResponse.json({ budget });
}
