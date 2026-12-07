"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/features/database";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/database/queries";
import { requireAuthenticatedUser } from "@/features/auth/guards";

export async function markNotificationReadAction(notificationId: string) {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.error || !auth.profile) return { error: auth.error };

    await markNotificationRead(db, notificationId, auth.userId);
    // Revalidate the whole /app layout, not just this page - the unread
    // bell badge is rendered by src/app/app/layout.tsx on every route, and
    // it needs to reflect the new count as soon as we navigate away.
    revalidatePath("/app", "layout");

    return { success: true };
  } catch (error) {
    console.error("Failed to mark notification read:", error);
    return { error: "Failed to mark notification read" };
  }
}

export async function markAllNotificationsReadAction() {
  try {
    const auth = await requireAuthenticatedUser();
    if (auth.error || !auth.profile) return { error: auth.error };

    await markAllNotificationsRead(db, auth.userId);
    revalidatePath("/app", "layout");

    return { success: true };
  } catch (error) {
    console.error("Failed to mark all notifications read:", error);
    return { error: "Failed to mark all notifications read" };
  }
}
