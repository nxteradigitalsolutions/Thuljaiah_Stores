'use server';

import { AppError, ValidationError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  createProductWithInitialVariant,
  deleteProductImage,
  saveProductVariant,
  toggleProductStatus,
  updateProduct,
  uploadProductImage,
} from '@/modules/catalogue/service';
import type {
  AdminProductImageDetail,
  AdminVariantDetail,
} from '@/modules/catalogue/types';

function toErrorResult(err: unknown): ActionResult<never> {
  if (err instanceof AppError) {
    return {
      success: false,
      error: { code: err.code, message: err.message },
    };
  }
  return {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Catalogue operation failed.',
    },
  };
}

export async function createProductAction(
  input: unknown,
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const data = await createProductWithInitialVariant(input);
    return { success: true, data, message: 'Product created.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateProductAction(
  productId: string,
  input: unknown,
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const data = await updateProduct(productId, input);
    return { success: true, data, message: 'Product updated.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function toggleProductStatusAction(
  input: unknown,
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  try {
    const data = await toggleProductStatus(input);
    return { success: true, data, message: 'Product status updated.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function saveProductVariantAction(
  input: unknown,
): Promise<ActionResult<AdminVariantDetail>> {
  try {
    const data = await saveProductVariant(input);
    return { success: true, data, message: 'Variant saved.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function uploadProductImageAction(
  formData: FormData,
): Promise<ActionResult<AdminProductImageDetail>> {
  try {
    const file = formData.get('file');
    const productId = formData.get('productId');
    const variantId = formData.get('variantId');
    const altText = formData.get('altText');
    const isPrimary = formData.get('isPrimary') === 'true';

    if (!(file instanceof File)) {
      throw new ValidationError('Please select an image file to upload.');
    }
    if (typeof productId !== 'string') {
      throw new ValidationError('Missing product ID.');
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

    return { success: true, data, message: 'Image uploaded.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function deleteProductImageAction(
  imageId: string,
): Promise<ActionResult<void>> {
  try {
    await deleteProductImage(imageId);
    return { success: true, data: undefined, message: 'Image removed.' };
  } catch (err) {
    return toErrorResult(err);
  }
}
