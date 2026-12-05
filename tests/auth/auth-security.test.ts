import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenError, UnauthorizedError, ValidationError } from '@/lib/errors';
import { checkRateLimit, resetMemoryRateLimits } from '@/lib/rate-limit';
import { sanitizeNextPath, signUpSchema } from '@/modules/auth/schema';
import {
  getCurrentAuthContext,
  getCustomerOrderDetail,
  requestPasswordReset,
  requireAdmin,
  requireAuth,
  resetPassword,
  setDefaultCustomerAddress,
  signInCustomer,
  signUpCustomer,
} from '@/modules/auth/service';

const mockGetUser = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

import { updateSession } from '@/lib/supabase/proxy';

interface MockSupabaseOptions {
  user?: { id: string; email: string; email_confirmed_at?: string | null } | null;
  authError?: { message: string } | null;
  roles?: string[];
  addresses?: Array<{
    id: string;
    user_id: string;
    label: string;
    recipient_name: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    is_default: boolean;
  }>;
  ordersByOwner?: Record<string, { id: string; order_number: string }>;
}

function createMockSupabase(opts: MockSupabaseOptions = {}) {
  const capturedQueries: Array<{ table: string; filters: Array<[string, unknown]> }> = [];

  const signUp = vi.fn(
    async (_payload: {
      email: string;
      password: string;
      options?: { emailRedirectTo?: string; data?: Record<string, unknown> };
    }) => ({
      data: { user: { id: 'u-new' }, session: null },
      error: null,
    }),
  );
  const signInWithPassword = vi.fn(async () => ({
    data: {
      user: opts.user ?? null,
      session: opts.user ? { access_token: 'tok' } : null,
    },
    error: opts.authError ?? null,
  }));
  const resetPasswordForEmail = vi.fn(async () => ({ data: {}, error: null }));
  const updateUser = vi.fn(async () => ({ data: { user: opts.user }, error: null }));
  const rpc = vi.fn(async () => ({ error: null }));

  function from(table: string) {
    const filters: Array<[string, unknown]> = [];
    capturedQueries.push({ table, filters });

    const chain = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters.push([col, val]);
        return chain;
      },
      order: () => chain,
      maybeSingle: async () => {
        if (table === 'orders') {
          const orderId = filters.find(([c]) => c === 'id')?.[1] as string;
          const userId = filters.find(([c]) => c === 'user_id')?.[1] as string;
          const record = opts.ordersByOwner?.[`${userId}:${orderId}`] ?? null;
          return { data: record, error: null };
        }
        return { data: null, error: null };
      },
      then: (resolve: (val: { data: unknown; error: null }) => void) => {
        if (table === 'user_roles') {
          const rows = (opts.roles ?? []).map((role) => ({ role }));
          return resolve({ data: rows, error: null });
        }
        if (table === 'addresses') {
          const userId = filters.find(([c]) => c === 'user_id')?.[1];
          const rows = (opts.addresses ?? []).filter((a) => a.user_id === userId);
          return resolve({ data: rows, error: null });
        }
        return resolve({ data: [], error: null });
      },
    };

    return chain;
  }

  return {
    client: {
      auth: {
        getUser: async () => ({
          data: { user: opts.user ?? null },
          error: opts.authError ?? null,
        }),
        signUp,
        signInWithPassword,
        resetPasswordForEmail,
        updateUser,
      },
      from,
      rpc,
    } as unknown as Parameters<typeof getCurrentAuthContext>[0],
    spies: {
      signUp,
      signInWithPassword,
      resetPasswordForEmail,
      updateUser,
      rpc,
      capturedQueries,
    },
  };
}

describe('Authentication & Authorization Security Suite', () => {
  beforeEach(() => {
    resetMemoryRateLimits();
    mockGetUser.mockReset();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';
  });

  describe('1. Unauthenticated access', () => {
    it('redirects unauthenticated requests for /account, /checkout, and /admin to /login with next', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      for (const path of ['/account', '/account/orders', '/checkout', '/admin']) {
        const req = new NextRequest(`http://localhost:3000${path}`);
        const res = await updateSession(req);
        expect(res.status).toBe(307);
        const location = res.headers.get('location');
        expect(location).toBe(
          `http://localhost:3000/login?next=${encodeURIComponent(path)}`,
        );
      }
    });

    it('throws UnauthorizedError from requireAuth and requireAdmin when unauthenticated', async () => {
      const { client } = createMockSupabase({ user: null });
      await expect(requireAuth(client)).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(requireAdmin(client)).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });

  describe('2. Customer access', () => {
    it('allows customer through requireAuth and rejects admin endpoints with ForbiddenError', async () => {
      const { client } = createMockSupabase({
        user: {
          id: 'cust-1',
          email: 'customer@example.in',
          email_confirmed_at: '2026-11-25T10:00:00Z',
        },
        roles: ['customer'],
      });

      const ctx = await requireAuth(client);
      expect(ctx.id).toBe('cust-1');
      expect(ctx.isAdmin).toBe(false);
      expect(ctx.roles).toEqual(['customer']);

      await expect(requireAdmin(client)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('blocks open redirects on next parameter during sign-in and callbacks', () => {
      expect(sanitizeNextPath('https://evil.com/phish', '/account')).toBe('/account');
      expect(sanitizeNextPath('//evil.com', '/account')).toBe('/account');
      expect(sanitizeNextPath('/\\evil.com', '/account')).toBe('/account');
      expect(sanitizeNextPath('/checkout?step=1', '/account')).toBe('/checkout?step=1');
    });
  });

  describe('3. Admin access', () => {
    it('allows verified admin through requireAdmin and defaults admin login redirect to /admin', async () => {
      const { client } = createMockSupabase({
        user: {
          id: 'admin-1',
          email: 'owner@thuljaiahstores.in',
          email_confirmed_at: '2026-11-25T10:00:00Z',
        },
        roles: ['customer', 'admin'],
      });

      const adminCtx = await requireAdmin(client);
      expect(adminCtx.isAdmin).toBe(true);
      expect(adminCtx.roles).toContain('admin');

      const loginResult = await signInCustomer(
        { email: 'owner@thuljaiahstores.in', password: 'StrongPassword1' },
        client,
      );
      expect(loginResult.nextPath).toBe('/admin');
    });

    it('redirects non-admin customers away from /admin nextPath to /account on login', async () => {
      const { client } = createMockSupabase({
        user: {
          id: 'cust-9',
          email: 'cust@example.com',
          email_confirmed_at: '2026-11-25T10:00:00Z',
        },
        roles: ['customer'],
      });

      const loginResult = await signInCustomer(
        {
          email: 'cust@example.com',
          password: 'StrongPassword1',
          next: '/admin',
        },
        client,
      );
      expect(loginResult.nextPath).toBe('/account');
    });
  });

  describe('4. Unauthorized role changes & escalation prevention', () => {
    it('rejects any attempt to pass role, roles, or isAdmin during registration', async () => {
      const { client, spies } = createMockSupabase();

      await expect(
        signUpCustomer(
          {
            fullName: 'Attacker',
            email: 'attacker@example.in',
            password: 'Password123',
            confirmPassword: 'Password123',
            role: 'admin',
          },
          'http://localhost:3000',
          client,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        signUpCustomer(
          {
            fullName: 'Attacker',
            email: 'attacker@example.in',
            password: 'Password123',
            confirmPassword: 'Password123',
            isAdmin: true,
          },
          'http://localhost:3000',
          client,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);

      // Zod strict schema also rejects extra role fields independently
      const strictCheck = signUpSchema.safeParse({
        fullName: 'Attacker',
        email: 'attacker@example.in',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'admin',
      });
      expect(strictCheck.success).toBe(false);
      expect(spies.signUp).not.toHaveBeenCalled();
    });

    it('never passes role metadata to Supabase signUp for legitimate customers', async () => {
      const { client, spies } = createMockSupabase();
      await signUpCustomer(
        {
          fullName: 'Ananya Deshmukh',
          email: 'ananya@example.in',
          phone: '9845012345',
          password: 'Password123',
          confirmPassword: 'Password123',
        },
        'http://localhost:3000',
        client,
      );

      expect(spies.signUp).toHaveBeenCalledTimes(1);
      const callArg = spies.signUp.mock.calls[0]?.[0];
      expect(callArg?.options?.data).toEqual({
        full_name: 'Ananya Deshmukh',
        phone: '9845012345',
      });
      expect(callArg?.options?.data).not.toHaveProperty('role');
    });
  });

  describe('5. Access to another customer records (ownership isolation)', () => {
    it('blocks setting default address on another customer address ID', async () => {
      const { client, spies } = createMockSupabase({
        user: { id: 'cust-a', email: 'a@example.in' },
        roles: ['customer'],
        addresses: [
          {
            id: 'addr-owned-by-b',
            user_id: 'cust-b',
            label: 'Home',
            recipient_name: 'Customer B',
            phone: '9845000000',
            line1: '123 Street',
            line2: null,
            landmark: null,
            city: 'Bengaluru',
            state: 'Karnataka',
            postal_code: '560001',
            country: 'IN',
            is_default: true,
          },
        ],
      });

      await expect(
        setDefaultCustomerAddress('addr-owned-by-b', client),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(spies.rpc).not.toHaveBeenCalled();
    });

    it('scopes order detail lookups strictly to the authenticated user ID', async () => {
      const { client, spies } = createMockSupabase({
        user: { id: 'cust-a', email: 'a@example.in' },
        roles: ['customer'],
        ordersByOwner: {
          'cust-b:order-b-1': { id: 'order-b-1', order_number: 'TS-20261125-0001' },
        },
      });

      const order = await getCustomerOrderDetail('order-b-1', client);
      expect(order).toBeNull();

      const orderQuery = spies.capturedQueries.find((q) => q.table === 'orders');
      expect(orderQuery?.filters).toContainEqual(['id', 'order-b-1']);
      expect(orderQuery?.filters).toContainEqual(['user_id', 'cust-a']);
    });
  });

  describe('6. Expired sessions', () => {
    it('treats expired or invalid JWT from auth.getUser() as unauthenticated and redirects', async () => {
      const { client } = createMockSupabase({
        user: null,
        authError: { message: 'JWT expired' },
      });

      expect(await getCurrentAuthContext(client)).toBeNull();
      await expect(requireAuth(client)).rejects.toBeInstanceOf(UnauthorizedError);
      await expect(
        resetPassword(
          { password: 'NewPassword1', confirmPassword: 'NewPassword1' },
          client,
        ),
      ).rejects.toBeInstanceOf(UnauthorizedError);

      mockGetUser.mockResolvedValue({
        data: { user: null },
        error: { message: 'JWT expired' },
      });
      const req = new NextRequest('http://localhost:3000/account');
      const res = await updateSession(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(
        'http://localhost:3000/login?next=%2Faccount',
      );
    });
  });

  describe('7. Password reset flow & brute-force rate limiting', () => {
    it('sends password reset link targeting /auth/callback?next=/reset-password without email enumeration', async () => {
      const { client, spies } = createMockSupabase();
      const result = await requestPasswordReset(
        { email: 'Customer@Example.in' },
        'https://thuljaiahstores.in',
        client,
      );

      expect(result.message).toContain('If an account exists');
      expect(spies.resetPasswordForEmail).toHaveBeenCalledWith(
        'customer@example.in',
        { redirectTo: 'https://thuljaiahstores.in/auth/callback?next=/reset-password' },
      );
    });

    it('enforces password policy and updates password only for authenticated recovery session', async () => {
      const { client, spies } = createMockSupabase({
        user: { id: 'cust-1', email: 'c@example.in' },
        roles: ['customer'],
      });

      await expect(
        resetPassword({ password: 'weak', confirmPassword: 'weak' }, client),
      ).rejects.toBeInstanceOf(ValidationError);

      await resetPassword(
        { password: 'NewPassword9', confirmPassword: 'NewPassword9' },
        client,
      );
      expect(spies.updateUser).toHaveBeenCalledWith({
        password: 'NewPassword9',
      });
    });

    it('throttles repeated requests via rate limiter', async () => {
      const key = 'auth:test:127.0.0.1';
      for (let i = 0; i < 3; i += 1) {
        const res = await checkRateLimit(key, 3, 60);
        expect(res.allowed).toBe(true);
      }
      const blocked = await checkRateLimit(key, 3, 60);
      expect(blocked.allowed).toBe(false);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    });
  });
});
