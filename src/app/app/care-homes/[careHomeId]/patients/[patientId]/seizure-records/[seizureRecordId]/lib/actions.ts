"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/features/database";
import {
  createNotifications,
  createSeizureRecordShare,
  createSeizureRecordShareRequest,
  deleteSeizureRecordById,
  deleteSeizureRecordShareById,
  getShareRequestReviewerIds,
  getSeizureRecordWithDetails,
  updateSeizureRecordById,
  upsertApprovedRecipient,
} from "@/features/database/queries";
import {
  generateToken,
  hashToken,
  sendShareLinkEmail,
  sendShareRequestPendingEmail,
} from "@/features/email";
import { SHARE_REQUEST_EXPIRY_DAYS } from "@/features/email/lib/constants";
import { formatDateTime, formatName } from "@/features/dashboard/lib/format";
import { requirePatientMutationAccess } from "@/features/auth/guards";
import { getAuthUserEmailsByIds } from "@/features/auth/admin";
import {
  assertOwnsVideoFile,
  deleteVideoFile,
} from "@/features/storage/actions";

export async function createSeizureRecordShareAction({
  seizureRecordId,
  recipientEmail,
  expiresInDays,
}: {
  seizureRecordId: string;
  recipientEmail: string;
  expiresInDays: number;
}) {
  try {
    const trimmedEmail = recipientEmail.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      return { error: "A valid recipient email is required" };
    }

    if (expiresInDays < 1 || expiresInDays > 30) {
      return { error: "Expiry must be between 1 and 30 days" };
    }

    const record = await getSeizureRecordWithDetails(db, seizureRecordId);
    if (!record) {
      return { error: "Seizure record not found" };
    }

    const { patient, careHome } = record;
    if (!patient || !careHome) {
      return {
        error: "Seizure record is missing patient or establishment data",
      };
    }

    const auth = await requirePatientMutationAccess(patient.id);
    if (auth.error || !auth.profile) {
      return { error: auth.error };
    }

    const membership = auth.memberships.find(
      (m) => m.careHome.id === careHome.id,
    );
    // Org-cascade admins never hold a direct care_home_members row, so an
    // undefined membership here only ever means "cascade admin" - they
    // always send immediately, same as a direct admin.
    const requiresApproval = membership?.role === "member";

    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
    if (!appUrl) {
      return {
        error: "App URL is not configured. Please set NEXT_PUBLIC_APP_URL.",
      };
    }

    if (requiresApproval) {
      const reviewDeadline = new Date();
      reviewDeadline.setDate(
        reviewDeadline.getDate() + SHARE_REQUEST_EXPIRY_DAYS,
      );

      const request = await createSeizureRecordShareRequest(db, {
        seizureRecordId,
        requestedBy: auth.userId,
        recipientEmail: trimmedEmail,
        expiresInDays,
        reviewDeadline: reviewDeadline.toISOString(),
      });

      // Best-effort: the request itself is already saved and will show up
      // on the approvals page even if this notify step fails.
      try {
        const reviewerIds = await getShareRequestReviewerIds(db, careHome);
        const approvalsUrl = `${appUrl}/app/approvals`;
        const staffName = formatName(
          auth.profile.firstName,
          auth.profile.lastName,
        );
        const patientName = formatName(patient.firstName, patient.lastName);

        await createNotifications(
          db,
          reviewerIds.map((reviewerId) => ({
            userId: reviewerId,
            type: "share_request_pending",
            title: `${staffName} wants to share a record`,
            body: `${patientName}'s seizure record, to be sent to ${trimmedEmail}.`,
            link: "/app/approvals",
          })),
        );

        const reviewerEmailById = await getAuthUserEmailsByIds(reviewerIds);
        await Promise.all(
          reviewerIds.map((reviewerId) => {
            const reviewerEmail = reviewerEmailById.get(reviewerId);
            if (!reviewerEmail) return Promise.resolve();
            return sendShareRequestPendingEmail({
              to: reviewerEmail,
              careHomeName: careHome.name ?? "Carpe Care",
              staffName,
              patientName,
              recipientEmail: trimmedEmail,
              approvalsUrl,
            });
          }),
        );
      } catch (notifyError) {
        console.error(
          "Failed to notify reviewers of share request:",
          notifyError,
        );
      }

      // Revalidate the whole /app layout, not just this page - reviewers'
      // pending-approvals bell badge is rendered by src/app/app/layout.tsx
      // on every route, and it needs to reflect this new request.
      revalidatePath("/app", "layout");
      revalidatePath(`/app/care-homes/${careHome.id}/patients/${patient.id}`);

      return { success: true, pendingApproval: true, request };
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);

    const rawLinkToken = generateToken();
    const linkTokenHash = hashToken(rawLinkToken);

    const share = await createSeizureRecordShare(db, {
      seizureRecordId,
      recipientEmail: trimmedEmail,
      expiresAt: expiresAt.toISOString(),
      linkTokenHash,
      sharedBy: auth.userId,
    });

    const shareUrl = `${appUrl}/share/${share.id}?token=${rawLinkToken}`;

    try {
      await sendShareLinkEmail({
        to: trimmedEmail,
        careHomeName: careHome.name ?? "Carpe Care",
        patientName: formatName(patient.firstName, patient.lastName),
        shareUrl,
        expiresAt: formatDateTime(share.expiresAt),
        recordId: seizureRecordId,
      });
    } catch (emailError) {
      console.error("Failed to send share link email:", emailError);
      await deleteSeizureRecordShareById(db, share.id);
      return { error: "Failed to send the share email. Please try again." };
    }

    // Best-effort: the share has already been created and emailed above -
    // never report failure for what is otherwise a successful share just
    // because the recipient-directory convenience write had a problem.
    try {
      await upsertApprovedRecipient(db, {
        patientId: patient.id,
        email: trimmedEmail,
        addedBy: auth.userId,
      });
    } catch (recipientError) {
      console.error("Failed to save approved recipient:", recipientError);
    }

    revalidatePath(`/app/care-homes/${careHome.id}/patients/${patient.id}`);

    return { success: true, share };
  } catch (error) {
    console.error("Failed to create share:", error);
    return { error: "Failed to create share link" };
  }
}

export async function deleteSeizureRecordAction({
  careHomeId,
  patientId,
  seizureRecordId,
}: {
  careHomeId: string;
  patientId: string;
  seizureRecordId: string;
}) {
  try {
    const auth = await requirePatientMutationAccess(patientId);
    if (auth.error) {
      return { error: auth.error };
    }

    const deleted = await deleteSeizureRecordById(db, seizureRecordId, {
      careHomeId,
      patientId,
    });

    if (!deleted) {
      return { error: "Seizure record not found" };
    }

    if (deleted.videoId) {
      await deleteVideoFile(deleted.videoId);
    }

    revalidatePath(`/app/care-homes/${careHomeId}/patients/${patientId}`);
    revalidatePath(`/app/care-homes/${careHomeId}`);

    return { success: true };
  } catch (error) {
    console.error("Failed to delete seizure record:", error);
    return { error: "Failed to delete seizure record" };
  }
}

export async function updateSeizureRecordAction({
  careHomeId,
  patientId,
  seizureRecordId,
  recordedAt,
  durationSeconds,
  videoDurationSeconds,
  seizureType,
  notes,
  videoId,
}: {
  careHomeId: string;
  patientId: string;
  seizureRecordId: string;
  recordedAt: string;
  durationSeconds: number;
  videoDurationSeconds?: number;
  seizureType?: string;
  notes?: string;
  videoId?: string;
}) {
  try {
    const auth = await requirePatientMutationAccess(patientId);
    if (auth.error || !auth.userId) {
      return {
        error: auth.error ?? "You do not have permission to edit this record",
      };
    }

    const record = await getSeizureRecordWithDetails(db, seizureRecordId, {
      careHomeId,
      patientId,
    });
    if (!record) {
      return { error: "Seizure record not found" };
    }

    if (!recordedAt || !durationSeconds || durationSeconds <= 0) {
      return { error: "Date/time and a positive duration are required" };
    }

    if (!seizureType?.trim()) {
      return { error: "Seizure type is required" };
    }

    if (videoId && !(await assertOwnsVideoFile(videoId, auth.userId))) {
      return { error: "Invalid video" };
    }

    const previousVideoId = record.seizureRecord.videoId;

    await updateSeizureRecordById(
      db,
      seizureRecordId,
      {
        recordedAt,
        durationSeconds,
        ...(videoDurationSeconds != null ? { videoDurationSeconds } : {}),
        seizureType: seizureType.trim() || null,
        notes: notes?.trim() || null,
        ...(videoId ? { videoId } : {}),
      },
      { careHomeId, patientId },
    );

    if (videoId && previousVideoId && previousVideoId !== videoId) {
      await deleteVideoFile(previousVideoId);
    }

    revalidatePath(
      `/app/care-homes/${careHomeId}/patients/${patientId}/seizure-records/${seizureRecordId}`,
    );
    revalidatePath(`/app/care-homes/${careHomeId}/patients/${patientId}`);
    revalidatePath(`/app/care-homes/${careHomeId}`);

    return { success: true };
  } catch (error) {
    console.error("Failed to update seizure record:", error);
    return { error: "Failed to update seizure record" };
  }
}
