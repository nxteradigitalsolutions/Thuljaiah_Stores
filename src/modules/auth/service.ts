import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { ForbiddenError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { createClient } from '@/lib/supabase/server';
import {
  deleteOwnAddress,
  fetchOwnAddresses,
  fetchOwnOrderById,
  fetchOwnOrders,
  fetchProfile,
  fetchUserRoles,
  updateOwnProfile,
  upsertOwnAddress,
} from '@/modules/auth/repository';
import {
  addressSchema,
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  sanitizeNextPath,
  signInSchema,
  signUpSchema,
  updateProfileSchema,
} from '@/modules/auth/schema';
import type { AuthenticatedUser } from '@/modules/auth/types';

async function resolveClient(client?: SupabaseClient): Promise<SupabaseClient> {
  return client ?? (await createClient());
}

async function resolveAuthContextFromClient(
  supabase: SupabaseClient,
): Promise<AuthenticatedUser | null> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user || !user.email) {
    return null;
  }

  const roles = await fetchUserRoles(supabase, user.id);

  return {
    id: user.id,
    email: user.email,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    roles,
    isAdmin: roles.includes('admin'),
  };
}

const getCachedRequestAuthContext = cache(
  async (): Promise<AuthenticatedUser | null> => {
    try {
      const cookieStore = await cookies();
      const hasSessionCookie = cookieStore
        .getAll()
        .some((c) => c.name.startsWith('sb-'));
      if (!hasSessionCookie) {
        return null;
      }
    } catch {
      // Non-request context fallback
    }

    let supabase: SupabaseClient;
    try {
      supabase = await createClient();
    } catch {
      return null;
    }

    return resolveAuthContextFromClient(supabase);
  },
);

/**
 * Resolves the verified Supabase Auth user via auth.getUser() (never getSession())
 * and attaches database roles from public.user_roles.
 * Request-scoped via React cache() to avoid duplicate auth lookups across layout & pages.
 */
export async function getCurrentAuthContext(
  client?: SupabaseClient,
): Promise<AuthenticatedUser | null> {
  if (client) {
    return resolveAuthContextFromClient(client);
  }
  return getCachedRequestAuthContext();
}

export async function requireAuth(
  client?: SupabaseClient,
): Promise<AuthenticatedUser> {
  const ctx = await getCurrentAuthContext(client);
  if (!ctx) {
    throw new UnauthorizedError('Please sign in to continue.');
  }
  return ctx;
}

export async function requireAdmin(
  client?: SupabaseClient,
): Promise<AuthenticatedUser> {
  const ctx = await requireAuth(client);
  if (!ctx.isAdmin) {
    throw new ForbiddenError('Administrator privileges are required.');
  }
  return ctx;
}

export async function signUpCustomer(
  rawInput: unknown,
  origin: string,
  client?: SupabaseClient,
) {
  if (
    rawInput &&
    typeof rawInput === 'object' &&
    ('role' in rawInput || 'roles' in rawInput || 'isAdmin' in rawInput)
  ) {
    throw new ForbiddenError(
      'Role assignment is not allowed during customer registration.',
    );
  }

  const parsed = signUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid registration details.',
    );
  }

  const supabase = await resolveClient(client);
  const nextPath = sanitizeNextPath(parsed.data.next, '/account');
  const emailRedirectTo = `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo,
      data: {
        full_name: parsed.data.fullName,
        ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
      },
    },
  });

  if (error) {
    throw new ValidationError(error.message);
  }

  const needsVerification = !data.session;
  return {
    email: parsed.data.email,
    needsVerification,
    nextPath,
  };
}

export async function signInCustomer(
  rawInput: unknown,
  client?: SupabaseClient,
) {
  const parsed = signInSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid sign-in details.',
    );
  }

  const supabase = await resolveClient(client);
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    if (error?.message.toLowerCase().includes('email not confirmed')) {
      throw new UnauthorizedError(
        'Please verify your email address before signing in.',
      );
    }
    throw new UnauthorizedError('Invalid email or password.');
  }

  const roles = await fetchUserRoles(supabase, data.user.id);
  const isAdmin = roles.includes('admin');
  const defaultNext = isAdmin ? '/admin' : '/account';
  let nextPath = sanitizeNextPath(parsed.data.next, defaultNext);
  if (!isAdmin && (nextPath === '/admin' || nextPath.startsWith('/admin/'))) {
    nextPath = '/account';
  }

  return {
    userId: data.user.id,
    roles,
    nextPath,
  };
}

export async function resendVerificationEmail(
  rawInput: unknown,
  origin: string,
  client?: SupabaseClient,
) {
  const parsed = resendVerificationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Enter a valid email address.',
    );
  }

  const supabase = await resolveClient(client);
  await supabase.auth.resend({
    type: 'signup',
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/account`,
    },
  });
}

export async function requestPasswordReset(
  rawInput: unknown,
  origin: string,
  client?: SupabaseClient,
) {
  const parsed = forgotPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Enter a valid email address.',
    );
  }

  const supabase = await resolveClient(client);
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  // Always return uniform response to avoid email enumeration.
  return {
    message:
      'If an account exists for that email, a password reset link has been sent.',
  };
}

export async function resetPassword(
  rawInput: unknown,
  client?: SupabaseClient,
) {
  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid password input.',
    );
  }

  const supabase = await resolveClient(client);
  await requireAuth(supabase);

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    throw new ValidationError(error.message);
  }
}

export async function signOutUser(client?: SupabaseClient) {
  const supabase = await resolveClient(client);
  await supabase.auth.signOut();
}

export async function getCustomerAccountData(client?: SupabaseClient) {
  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  const [profile, addresses] = await Promise.all([
    fetchProfile(supabase, authUser.id),
    fetchOwnAddresses(supabase, authUser.id),
  ]);

  return { authUser, profile, addresses };
}

export async function updateCustomerProfile(
  rawInput: unknown,
  client?: SupabaseClient,
) {
  const parsed = updateProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid profile details.',
    );
  }

  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  await updateOwnProfile(supabase, authUser.id, parsed.data);
}

export async function saveCustomerAddress(
  rawInput: unknown,
  client?: SupabaseClient,
) {
  const parsed = addressSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid address details.',
    );
  }

  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  return upsertOwnAddress(supabase, authUser.id, parsed.data);
}

export async function removeCustomerAddress(
  addressId: string,
  client?: SupabaseClient,
) {
  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  await deleteOwnAddress(supabase, authUser.id, addressId);
}

export async function setDefaultCustomerAddress(
  addressId: string,
  client?: SupabaseClient,
) {
  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  const addresses = await fetchOwnAddresses(supabase, authUser.id);
  if (!addresses.some((addr) => addr.id === addressId)) {
    throw new ForbiddenError('You cannot modify another customer address.');
  }

  const { error } = await supabase.rpc('set_default_address', {
    p_address_id: addressId,
  });
  if (error) {
    throw new ValidationError(error.message);
  }
}

export async function getCustomerOrders(client?: SupabaseClient) {
  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  return fetchOwnOrders(supabase, authUser.id);
}

export async function getCustomerOrderDetail(
  orderId: string,
  client?: SupabaseClient,
) {
  const supabase = await resolveClient(client);
  const authUser = await requireAuth(supabase);
  return fetchOwnOrderById(supabase, authUser.id, orderId);
}
