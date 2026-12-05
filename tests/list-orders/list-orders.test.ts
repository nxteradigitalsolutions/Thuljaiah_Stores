import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ValidationError } from '@/lib/errors';

const { revalidatePathMock } = vi.hoisted(() => ({
  revalidatePathMock: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: revalidatePathMock,
}));

import {
  adminUpdateListRequestSchema,
  createListRequestMetaSchema,
  normalizeIndianPhone,
} from '@/modules/list-orders/schema';
import { createShoppingListRequest } from '@/modules/list-orders/service';

describe('Shopping List Capture & Processing Module', () => {
  it('enforces RLS and private storage bucket in migration 20261205000001', () => {
    const sql = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../supabase/migrations/20261205000001_shopping_list_requests.sql',
      ),
      'utf8',
    );

    expect(sql).toContain('ALTER TABLE public.list_requests ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain('ALTER TABLE public.list_request_items ENABLE ROW LEVEL SECURITY;');
    expect(sql).toContain("('shopping-lists', 'shopping-lists', false");
    expect(sql).toContain('public.is_admin()');
  });

  it('normalizes Indian mobile numbers and validates image or notes requirement', () => {
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('9876543210');

    const neitherProvided = createListRequestMetaSchema.safeParse({
      customerName: 'Ramesh Rao',
      customerPhone: '+91 9876543210',
      line1: '12 Temple Street',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500001',
      customerNotes: '',
      hasImage: false,
    });
    expect(neitherProvided.success).toBe(false);

    const imageProvided = createListRequestMetaSchema.safeParse({
      customerName: 'Ramesh Rao',
      customerPhone: '+91 9876543210',
      line1: '12 Temple Street',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500001',
      customerNotes: '',
      hasImage: true,
    });
    expect(imageProvided.success).toBe(true);
    if (imageProvided.success) {
      expect(imageProvided.data.customerPhone).toBe('9876543210');
    }
  });

  it('validates admin itemized quote updates properly', () => {
    const valid = adminUpdateListRequestSchema.safeParse({
      listRequestId: '11111111-1111-4111-8111-111111111101',
      status: 'quoted',
      paymentMethod: 'cod',
      adminNotes: 'Packed and ready for confirmation',
      quotedTotalPaise: 32500,
      items: [
        {
          variantId: null,
          itemName: 'Toor Dal Unpolished',
          quantityText: '2 kg',
          unitPricePaise: 16250,
          lineTotalPaise: 32500,
          isAvailable: true,
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it('rejects unsupported MIME types before calling Supabase storage', async () => {
    await expect(
      createShoppingListRequest({
        userId: null,
        customerName: 'Sita Devi',
        customerPhone: '9876543210',
        line1: '45 Main Road',
        city: 'Hyderabad',
        state: 'Telangana',
        postalCode: '500002',
        image: {
          fileName: 'list.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 1024,
          fileBytes: new Uint8Array([1, 2, 3]),
        },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
