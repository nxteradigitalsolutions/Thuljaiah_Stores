import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readMigration(filename: string): string {
  return fs.readFileSync(
    path.resolve(__dirname, '../../supabase/migrations', filename),
    'utf8',
  );
}

describe('Database RLS & Privilege Escalation Guardrails (SQL Audit)', () => {
  const rbacSql = readMigration('20261125000001_extensions_and_auth_rbac.sql');
  const rlsSql = readMigration('20261125000005_indexes_and_rls.sql');

  it('revokes client INSERT/UPDATE/DELETE privileges on user_roles and immutable ledgers', () => {
    expect(rlsSql).toContain(
      'REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM anon, authenticated;',
    );
    expect(rlsSql).toContain(
      'REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM anon, authenticated;',
    );
    expect(rlsSql).toContain(
      'REVOKE INSERT, UPDATE, DELETE ON public.inventory_movements FROM anon, authenticated;',
    );
  });

  it('enforces customer-only role assignment in handle_new_user() trigger', () => {
    expect(rbacSql).toContain("VALUES (NEW.id, 'customer')");
    expect(rbacSql).not.toContain("VALUES (NEW.id, 'admin')");
    expect(rbacSql).toContain('SET search_path = public, auth, pg_temp');
  });

  it('enables RLS on all 21 application tables', () => {
    const tables = [
      'profiles',
      'user_roles',
      'addresses',
      'categories',
      'products',
      'product_variants',
      'product_images',
      'inventory',
      'carts',
      'cart_items',
      'coupons',
      'store_settings',
      'orders',
      'order_items',
      'inventory_movements',
      'payments',
      'refunds',
      'shipments',
      'order_status_history',
      'audit_logs',
      'payment_webhook_events',
    ];

    for (const table of tables) {
      expect(rlsSql).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`,
      );
    }
  });

  it('has zero INSERT/UPDATE/DELETE policies allowing non-admins to write user_roles', () => {
    const writePolicyPattern =
      /CREATE POLICY[\s\S]*?ON\s+public\.user_roles\s+FOR\s+(INSERT|UPDATE|DELETE|ALL)/i;
    expect(writePolicyPattern.test(rlsSql)).toBe(false);
  });
});
