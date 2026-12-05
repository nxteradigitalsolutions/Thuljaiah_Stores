import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import { createAdminClient } from '@/lib/supabase/admin';

function verifyCronSecret(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');
  if (!expected || !authHeader?.startsWith('Bearer ')) {
    return false;
  }

  const provided = authHeader.slice('Bearer '.length);
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handleRelease(request: NextRequest) {
  if (!verifyCronSecret(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const adminSupabase = createAdminClient();
    const { data, error } = await adminSupabase.rpc(
      'release_expired_reservations',
    );

    if (error) {
      return NextResponse.json(
        { error: 'Failed to release reservations' },
        { status: 500 },
      );
    }

    const releasedCount = Number(data ?? 0);
    if (releasedCount > 0) {
      revalidateCatalogTags([CACHE_TAGS.products], ['/products']);
    }

    return NextResponse.json({ releasedCount });
  } catch {
    return NextResponse.json(
      { error: 'Reservation cleanup error' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  return handleRelease(request);
}

export async function GET(request: NextRequest) {
  return handleRelease(request);
}
