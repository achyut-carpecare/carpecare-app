"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/features/database";
import {
  claimPendingShareRequest,
  createNotification,
  createSeizureRecordShare,
  deleteSeizureRecordShareById,
  getSeizureRecordShareRequestById,
  updateSeizureRecordShareRequestById,
  upsertApprovedRecipient,
} from "@/features/database/queries";
import {
  generateToken,
  hashToken,
  sendShareLinkEmail,
  sendShareRequestApprovedEmail,
  sendShareRequestDeclinedEmail,
} from "@/features/email";
import { formatDateTime, formatName } from "@/features/dashboard/lib/format";
import { requireCareHomeAdmin, type GuardOk } from "@/features/auth/guards";
import { getAuthUserEmailsByIds } from "@/features/auth/admin";
import type { ShareRequestWithDetails } from "@/features/database/queries";

type LoadReviewableRequestResult =
  | { ok: false; error: string }
  | { ok: true; details: ShareRequestWithDetails; auth: GuardOk };

async function loadReviewableRequest(
  requestId: string,
): Promise<LoadReviewableRequestResult> {
  const details = await getSeizureRecordShareRequestById(db, requestId);
  if (!details) {
    return { ok: false, error: "Share request not found" };
  }

  const auth = await requireCareHomeAdmin(details.careHome.id);
  if (auth.error || !auth.profile) {
    return {
      ok: false,
      error: auth.error ?? "You do not have permission to review this request",
    };
  }

  return { ok: true, details, auth };
}

const ALREADY_REVIEWED_ERROR =
  "This request has already been reviewed or has expired";

export async function approveShareRequestAction({
  requestId,
}: {
  requestId: string;
}) {
  try {
    const loaded = await loadReviewableRequest(requestId);
    if (!loaded.ok) return { error: loaded.error };

    const { details, auth } = loaded;
    const { request, seizureRecord, patient, careHome, requestedByProfile } =
      details;

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
    if (!appUrl) {
      return {
        error: "App URL is not configured. Please set NEXT_PUBLIC_APP_URL.",
      };
    }

    // Atomically claim the request - only succeeds if it's still pending.
    // If another admin already approved/declined it, or the expiry sweep
    // just caught it, this returns undefined and we stop before creating a
    // second share or emailing the recipient twice.
    const claimed = await claimPendingShareRequest(db, request.id, {
      status: "approved",
      reviewedBy: auth.userId,
      reviewedAt: new Date().toISOString(),
    });
    if (!claimed) {
      return { error: ALREADY_REVIEWED_ERROR };
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + request.expiresInDays);

    const rawLinkToken = generateToken();
    const linkTokenHash = hashToken(rawLinkToken);

    const share = await createSeizureRecordShare(db, {
      seizureRecordId: request.seizureRecordId,
      recipientEmail: request.recipientEmail,
      expiresAt: expiresAt.toISOString(),
      linkTokenHash,
      sharedBy: request.requestedBy,
    });

    const shareUrl = `${appUrl}/share/${share.id}?token=${rawLinkToken}`;

    try {
      await sendShareLinkEmail({
        to: request.recipientEmail,
        careHomeName: careHome.name ?? "Carpe Care",
        patientName: formatName(patient.firstName, patient.lastName),
        shareUrl,
        expiresAt: formatDateTime(share.expiresAt),
        recordId: seizureRecord.id,
      });
    } catch (emailError) {
      console.error("Failed to send share link email:", emailError);
      await deleteSeizureRecordShareById(db, share.id);
      // Give the request back so another attempt can be made.
      await updateSeizureRecordShareRequestById(db, request.id, {
        status: "pending",
        reviewedBy: null,
        reviewedAt: null,
      });
      return { error: "Failed to send the share email. Please try again." };
    }

    // Best-effort, same as the direct-send path: the share has already
    // been created and emailed above, so this convenience write should
    // never turn a successful approval into a reported failure.
    try {
      await upsertApprovedRecipient(db, {
        patientId: patient.id,
        email: request.recipientEmail,
        addedBy: request.requestedBy,
      });
    } catch (recipientError) {
      console.error("Failed to save approved recipient:", recipientError);
    }

    await updateSeizureRecordShareRequestById(db, request.id, {
      resultingShareId: share.id,
    });

    if (request.requestedBy) {
      const recordUrl = `${appUrl}/app/care-homes/${careHome.id}/patients/${patient.id}/seizure-records/${seizureRecord.id}`;
      const patientName = formatName(patient.firstName, patient.lastName);

      await createNotification(db, {
        userId: request.requestedBy,
        type: "share_request_approved",
        title: "Your share request was approved",
        body: `${patientName}'s record was sent to ${request.recipientEmail}.`,
        link: recordUrl,
      });

      if (requestedByProfile) {
        try {
          const requestedByEmail = (
            await getAuthUserEmailsByIds([request.requestedBy])
          ).get(request.requestedBy);
          if (requestedByEmail) {
            await sendShareRequestApprovedEmail({
              to: requestedByEmail,
              careHomeName: careHome.name ?? "Carpe Care",
              patientName,
              recipientEmail: request.recipientEmail,
              recordUrl,
            });
          }
        } catch (notifyError) {
          console.error("Failed to notify submitter of approval:", notifyError);
        }
      }
    }

    // Revalidate the whole /app layout, not just these pages - the
    // pending-approvals bell badge is rendered by src/app/app/layout.tsx on
    // every route, and it needs to reflect the new count right away.
    revalidatePath("/app", "layout");
    revalidatePath(`/app/care-homes/${careHome.id}/patients/${patient.id}`);

    return { success: true };
  } catch (error) {
    console.error("Failed to approve share request:", error);
    return { error: "Failed to approve share request" };
  }
}

export async function declineShareRequestAction({
  requestId,
  reason,
}: {
  requestId: string;
  reason?: string;
}) {
  try {
    const loaded = await loadReviewableRequest(requestId);
    if (!loaded.ok) return { error: loaded.error };

    const { details, auth } = loaded;
    const { request, seizureRecord, patient, careHome, requestedByProfile } =
      details;

    const trimmedReason = reason?.trim() || null;

    const claimed = await claimPendingShareRequest(db, request.id, {
      status: "declined",
      reviewedBy: auth.userId,
      reviewedAt: new Date().toISOString(),
      declineReason: trimmedReason,
    });
    if (!claimed) {
      return { error: ALREADY_REVIEWED_ERROR };
    }

    if (request.requestedBy) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
      const patientName = formatName(patient.firstName, patient.lastName);
      const recordUrl = appUrl
        ? `${appUrl}/app/care-homes/${careHome.id}/patients/${patient.id}/seizure-records/${seizureRecord.id}`
        : undefined;

      await createNotification(db, {
        userId: request.requestedBy,
        type: "share_request_declined",
        title: "Your share request was declined",
        body:
          trimmedReason ??
          `The share to ${request.recipientEmail} was not sent.`,
        link: recordUrl ?? null,
      });

      if (requestedByProfile && appUrl) {
        try {
          const requestedByEmail = (
            await getAuthUserEmailsByIds([request.requestedBy])
          ).get(request.requestedBy);
          if (requestedByEmail) {
            await sendShareRequestDeclinedEmail({
              to: requestedByEmail,
              careHomeName: careHome.name ?? "Carpe Care",
              patientName,
              recipientEmail: request.recipientEmail,
              declineReason: trimmedReason,
              recordUrl: recordUrl!,
            });
          }
        } catch (notifyError) {
          console.error("Failed to notify submitter of decline:", notifyError);
        }
      }
    }

    revalidatePath("/app", "layout");

    return { success: true };
  } catch (error) {
    console.error("Failed to decline share request:", error);
    return { error: "Failed to decline share request" };
  }
}
