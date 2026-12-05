import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AppRole,
  CustomerAddress,
  CustomerOrderSummary,
  UserProfile,
} from '@/modules/auth/types';

export async function fetchUserRoles(
  supabase: SupabaseClient,
  userId: string,
): Promise<AppRole[]> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  if (error || !data) {
    return [];
  }

  return data
    .map((row) => row.role)
    .filter((role): role is AppRole => role === 'customer' || role === 'admin');
}

export async function fetchProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    fullName: data.full_name,
    email: data.email,
    phone: data.phone,
    createdAt: data.created_at,
  };
}

export async function updateOwnProfile(
  supabase: SupabaseClient,
  userId: string,
  input: { fullName: string; phone?: string },
) {
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: input.fullName,
      phone: input.phone ? input.phone : null,
    })
    .eq('id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchOwnAddresses(
  supabase: SupabaseClient,
  userId: string,
): Promise<CustomerAddress[]> {
  const { data, error } = await supabase
    .from('addresses')
    .select(
      'id, user_id, label, recipient_name, phone, line1, line2, landmark, city, state, postal_code, country, is_default',
    )
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    userId: row.user_id,
    label: row.label,
    recipientName: row.recipient_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2,
    landmark: row.landmark,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    country: row.country,
    isDefault: row.is_default,
  }));
}

export async function upsertOwnAddress(
  supabase: SupabaseClient,
  userId: string,
  input: {
    id?: string;
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
    isDefault: boolean;
  },
): Promise<string> {
  const payload = {
    label: input.label,
    recipient_name: input.recipientName,
    phone: input.phone,
    line1: input.line1,
    line2: input.line2 || null,
    landmark: input.landmark || null,
    city: input.city,
    state: input.state,
    postal_code: input.postalCode,
    country: 'IN',
  };

  let addressId = input.id;

  if (addressId) {
    const { data, error } = await supabase
      .from('addresses')
      .update(payload)
      .eq('id', addressId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle();

    if (error || !data) {
      throw new Error(error?.message ?? 'Address not found');
    }
  } else {
    const { data, error } = await supabase
      .from('addresses')
      .insert({ ...payload, user_id: userId, is_default: false })
      .select('id')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Unable to create address');
    }
    addressId = data.id;
  }

  if (input.isDefault && addressId) {
    const { error } = await supabase.rpc('set_default_address', {
      p_address_id: addressId,
    });
    if (error) {
      throw new Error(error.message);
    }
  }

  return addressId!;
}

export async function deleteOwnAddress(
  supabase: SupabaseClient,
  userId: string,
  addressId: string,
) {
  const { data, error } = await supabase
    .from('addresses')
    .delete()
    .eq('id', addressId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message ?? 'Address not found');
  }
}

export async function fetchOwnOrders(
  supabase: SupabaseClient,
  userId: string,
): Promise<CustomerOrderSummary[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(
      'id, order_number, status, payment_method, payment_status, total_paise, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error || !data) {
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    orderNumber: row.order_number,
    status: row.status,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    totalPaise: Number(row.total_paise),
    createdAt: row.created_at,
  }));
}

export async function fetchOwnOrderById(
  supabase: SupabaseClient,
  userId: string,
  orderId: string,
) {
  const { data, error } = await supabase
    .from('orders')
    .select(
      `
      id, order_number, user_id, status, payment_method, payment_status,
      subtotal_paise, discount_paise, shipping_paise, cod_fee_paise,
      tax_included_paise, total_paise, coupon_code, shipping_address_snapshot,
      tracking_carrier, tracking_number, reservation_expires_at, created_at,
      order_items (
        id, product_name, variant_title, sku, image_url, quantity,
        unit_price_paise, line_total_paise, gst_rate_bps
      ),
      order_status_history (
        id, from_status, to_status, note, created_at
      )
    `,
    )
    .eq('id', orderId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}
