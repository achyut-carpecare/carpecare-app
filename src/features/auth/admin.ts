"use server";

import { createClient } from "@supabase/supabase-js";

export async function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}

export async function getAuthUserEmailsByIds(userIds: string[]) {
  const emailById = new Map<string, string | undefined>();
  if (userIds.length === 0) return emailById;

  const adminClient = await createAdminClient();

  // Per-ID lookups rather than listUsers() + filter: listUsers() defaults
  // to 50 users per page, so it would silently miss anyone beyond the
  // first page once the platform has more users than that. This scales
  // with how many IDs are being resolved (typically a handful - one
  // establishment's or org's members), not with total platform size.
  await Promise.all(
    userIds.map(async (userId) => {
      const { data, error } = await adminClient.auth.admin.getUserById(userId);
      if (error) {
        console.error(`Failed to look up auth user ${userId}:`, error);
        emailById.set(userId, undefined);
        return;
      }
      emailById.set(userId, data.user?.email);
    }),
  );

  return emailById;
}

const LIST_USERS_PAGE_SIZE = 1000;

/**
 * Does any platform account already use this email? There's no
 * get-user-by-email in the Admin API, so this has to search - unlike
 * getAuthUserEmailsByIds, this can't avoid listUsers()'s pagination by
 * looking up a known ID, so it pages through everyone until it finds a
 * match or runs out of pages, rather than only checking the first page.
 * Throws on a list failure rather than guessing either way, so the caller
 * can tell "couldn't verify" apart from "verified, and it's a duplicate".
 */
export async function authUserEmailExists(email: string): Promise<boolean> {
  const adminClient = await createAdminClient();
  const normalized = email.toLowerCase();

  let page = 1;
  while (true) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: LIST_USERS_PAGE_SIZE,
    });

    if (error) {
      throw new Error(`Failed to list auth users: ${error.message}`);
    }

    if (data.users.some((u) => u.email?.toLowerCase() === normalized)) {
      return true;
    }

    if (!data.nextPage) {
      return false;
    }
    page = data.nextPage;
  }
}
