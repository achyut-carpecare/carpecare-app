import { db } from "@/features/database";
import {
  claimPendingShareRequest,
  createNotifications,
  getExpiredPendingShareRequests,
  getShareRequestReviewerIds,
} from "@/features/database/queries";
import { sendShareRequestExpiredEmail } from "@/features/email";
import { getAuthUserEmailsByIds } from "@/features/auth/admin";
import { formatName } from "@/features/dashboard/lib/format";

/**
 * Flips any pending share request past its review deadline to "expired" and
 * notifies everyone involved. There's no cron/queue infra in this app, so
 * this runs best-effort on every authenticated page load (see app/layout.tsx)
 * instead - cheap thanks to the partial index on (review_deadline) WHERE
 * status = 'pending', and safe to call repeatedly since each row is only
 * ever picked up once it's still "pending".
 */
export async function expireOverdueShareRequests(): Promise<void> {
  try {
    const expired = await getExpiredPendingShareRequests(db, new Date());
    if (expired.length === 0) return;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");

    for (const details of expired) {
      const { request, seizureRecord, patient, careHome } = details;

      // Atomic: if an admin approved/declined this in the same instant,
      // the claim loses and we skip it entirely rather than notifying
      // people about an "expiry" that didn't actually happen.
      const claimed = await claimPendingShareRequest(db, request.id, {
        status: "expired",
      });
      if (!claimed) continue;

      const patientName = formatName(patient.firstName, patient.lastName);
      const recordUrl = appUrl
        ? `${appUrl}/app/care-homes/${careHome.id}/patients/${patient.id}/seizure-records/${seizureRecord.id}`
        : null;

      const reviewerIds = await getShareRequestReviewerIds(db, careHome);
      const notifyUserIds = Array.from(
        new Set([
          ...(request.requestedBy ? [request.requestedBy] : []),
          ...reviewerIds,
        ]),
      );

      await createNotifications(
        db,
        notifyUserIds.map((userId) => ({
          userId,
          type: "share_request_expired",
          title: "A share request expired unreviewed",
          body: `${patientName}'s record, to ${request.recipientEmail}, is no longer flagged to share.`,
          link: recordUrl,
        })),
      );

      if (!recordUrl) continue;

      try {
        const emailById = await getAuthUserEmailsByIds(notifyUserIds);
        await Promise.all(
          notifyUserIds.map((userId) => {
            const email = emailById.get(userId);
            if (!email) return Promise.resolve();
            return sendShareRequestExpiredEmail({
              to: email,
              careHomeName: careHome.name ?? "Carpe Care",
              patientName,
              recipientEmail: request.recipientEmail,
              recordUrl,
            });
          }),
        );
      } catch (notifyError) {
        console.error(
          "Failed to email participants of an expired share request:",
          notifyError,
        );
      }
    }
  } catch (error) {
    console.error("Failed to sweep expired share requests:", error);
  }
}
