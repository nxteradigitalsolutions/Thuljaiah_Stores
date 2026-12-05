#!/usr/bin/env node
/**
 * Secure Out-of-Band Initial Admin Provisioning CLI
 *
 * Usage:
 *   node scripts/provision-admin.mjs --email owner@thuljaiahstores.in
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL in the
 * operator environment (never exposed to browser or registration flows).
 */

import { createClient } from '@supabase/supabase-js';

function parseArgs(argv) {
  const idx = argv.indexOf('--email');
  if (idx === -1 || !argv[idx + 1]) {
    return null;
  }
  return argv[idx + 1].trim().toLowerCase();
}

async function main() {
  const email = parseArgs(process.argv.slice(2));
  if (!email) {
    console.error('Usage: node scripts/provision-admin.mjs --email <admin-email>');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.',
    );
    process.exit(1);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Locate existing confirmed user by email
  let targetUser = null;
  let page = 1;
  while (!targetUser) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) {
      console.error('Failed to list users:', error.message);
      process.exit(1);
    }
    targetUser = data.users.find(
      (u) => u.email?.toLowerCase() === email,
    );
    if (data.users.length < 100) break;
    page += 1;
  }

  if (!targetUser) {
    console.error(
      `No Supabase Auth user found for "${email}". Ask the operator to register and verify email first.`,
    );
    process.exit(1);
  }

  if (!targetUser.email_confirmed_at) {
    console.error(
      `User "${email}" has not verified their email address yet. Aborting admin promotion.`,
    );
    process.exit(1);
  }

  const { error: roleError } = await adminClient.from('user_roles').upsert(
    {
      user_id: targetUser.id,
      role: 'admin',
      assigned_by: targetUser.id,
    },
    { onConflict: 'user_id,role' },
  );

  if (roleError) {
    console.error('Failed to assign admin role:', roleError.message);
    process.exit(1);
  }

  await adminClient.from('audit_logs').insert({
    actor_id: targetUser.id,
    actor_role: 'system_cli',
    action: 'role.provision_admin',
    entity_type: 'user_roles',
    entity_id: targetUser.id,
    new_values: { email, role: 'admin' },
  });

  console.log(`Admin role provisioned for ${email} (user_id: ${targetUser.id}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
