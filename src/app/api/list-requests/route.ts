import { NextResponse, type NextRequest } from 'next/server';
import { AppError, ValidationError } from '@/lib/errors';
import { checkRateLimit } from '@/lib/rate-limit';
import { getCurrentAuthContext } from '@/modules/auth/service';
import { createShoppingListRequest } from '@/modules/list-orders/service';

export const runtime = 'nodejs';

function mapErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { success: false, error: { code: err.code, message: err.message } },
      { status: err.statusCode },
    );
  }
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to submit your shopping list.',
      },
    },
    { status: 500 },
  );
}

/**
 * Handles customer photo-list + delivery submission (camera capture or image upload).
 * Supports both authenticated customers and guest walk-in shoppers.
 */
export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const limit = await checkRateLimit(`list_requests:create:${ip}`, 10, 600);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many list submissions right now. Please wait a few minutes.',
          },
        },
        { status: 429 },
      );
    }

    const authUser = await getCurrentAuthContext();
    const formData = await request.formData().catch(() => {
      throw new ValidationError('Invalid multipart/form-data upload request.');
    });

    const fileEntry = formData.get('file');
    let imagePayload:
      | {
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          fileBytes: Uint8Array;
        }
      | null = null;

    if (fileEntry instanceof File && fileEntry.size > 0) {
      imagePayload = {
        fileName: fileEntry.name || 'shopping-list.jpg',
        mimeType: fileEntry.type || 'image/jpeg',
        sizeBytes: fileEntry.size,
        fileBytes: new Uint8Array(await fileEntry.arrayBuffer()),
      };
    }

    const readText = (key: string) => {
      const value = formData.get(key);
      return typeof value === 'string' ? value : '';
    };

    const data = await createShoppingListRequest({
      userId: authUser?.id ?? null,
      customerName: readText('customerName'),
      customerPhone: readText('customerPhone'),
      customerEmail: readText('customerEmail') || authUser?.email || '',
      line1: readText('line1'),
      line2: readText('line2'),
      city: readText('city'),
      state: readText('state'),
      postalCode: readText('postalCode'),
      customerNotes: readText('customerNotes'),
      paymentMethod: readText('paymentMethod') || 'cod',
      image: imagePayload,
    });

    return NextResponse.json(
      {
        success: true,
        data,
        message: `Shopping list ${data.requestNumber} received!`,
      },
      { status: 201 },
    );
  } catch (err) {
    return mapErrorResponse(err);
  }
}
