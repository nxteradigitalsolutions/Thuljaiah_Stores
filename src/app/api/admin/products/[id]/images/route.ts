import { NextResponse, type NextRequest } from 'next/server';
import { AppError, ValidationError } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/modules/auth/service';
import { uploadProductImage } from '@/modules/catalogue/service';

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
        message: err instanceof Error ? err.message : 'Image upload failed.',
      },
    },
    { status: 500 },
  );
}

/**
 * Handles direct multipart product image uploads without Server Action payload limits.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const supabase = await createClient();
    await requireAdmin(supabase);

    const { id: productId } = await context.params;
    const formData = await request.formData().catch(() => {
      throw new ValidationError('Invalid multipart/form-data upload request.');
    });
    const file = formData.get('file');
    const variantId = formData.get('variantId');
    const altText = formData.get('altText');
    const isPrimary = formData.get('isPrimary') === 'true';

    if (!(file instanceof File)) {
      throw new ValidationError('Please select an image file to upload.');
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const data = await uploadProductImage({
      productId,
      variantId: typeof variantId === 'string' && variantId ? variantId : null,
      altText: typeof altText === 'string' ? altText : '',
      isPrimary,
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      fileBytes: buffer,
    });

    return NextResponse.json(
      { success: true, data, message: 'Image uploaded.' },
      { status: 201 },
    );
  } catch (err) {
    return mapErrorResponse(err);
  }
}
