import { and, count, desc, eq, isNull } from "drizzle-orm";
import { schema, type DB } from "..";
import type { DBInsertTables, DBTables } from "../types";

export type NotificationType =
  | "share_request_pending"
  | "share_request_approved"
  | "share_request_declined"
  | "share_request_expired";

export async function createNotification(
  db: DB,
  data: DBInsertTables["notifications"],
): Promise<DBTables["notifications"]> {
  const [notification] = await db
    .insert(schema.notifications)
    .values(data)
    .returning();
  return notification;
}

export async function createNotifications(
  db: DB,
  rows: DBInsertTables["notifications"][],
): Promise<DBTables["notifications"][]> {
  if (rows.length === 0) return [];
  return await db.insert(schema.notifications).values(rows).returning();
}

export async function getNotificationsForUser(
  db: DB,
  userId: string,
  { limit }: { limit?: number } = {},
): Promise<DBTables["notifications"][]> {
  return await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(limit ?? 50);
}

export async function getUnreadNotificationCount(
  db: DB,
  userId: string,
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(schema.notifications)
    .where(
      and(
        eq(schema.notifications.userId, userId),
        isNull(schema.notifications.readAt),
      ),
    );
  return row?.value ?? 0;
}

export async function markNotificationRead(
  db: DB,
  id: string,
  userId: string,
): Promise<DBTables["notifications"] | undefined> {
  const [updated] = await db
    .update(schema.notifications)
    .set({ readAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.notifications.id, id),
        eq(schema.notifications.userId, userId),
      ),
    )
    .returning();
  return updated;
}

export async function markAllNotificationsRead(
  db: DB,
  userId: string,
): Promise<void> {
  await db
    .update(schema.notifications)
    .set({ readAt: new Date().toISOString() })
    .where(
      and(
        eq(schema.notifications.userId, userId),
        isNull(schema.notifications.readAt),
      ),
    );
}
