import { render } from "@react-email/components";
import { resend, DEFAULT_FROM } from "./transporter";
import { ShareLinkEmail } from "./templates/share-link";
import { ShareOtpEmail } from "./templates/share-otp";
import { InvitationEmail } from "./templates/invite-link";
import { OrganisationInviteEmail } from "./templates/organisation-invite";
import { PlatformInviteEmail } from "./templates/platform-invite";
import { HelpRequestEmail } from "./templates/help-request";
import { ShareRequestPendingEmail } from "./templates/share-request-pending";
import { ShareRequestApprovedEmail } from "./templates/share-request-approved";
import { ShareRequestDeclinedEmail } from "./templates/share-request-declined";
import { ShareRequestExpiredEmail } from "./templates/share-request-expired";

export * from "./lib/crypto";

const SUPPORT_EMAIL = "contact@carpecare.co.uk";

async function sendEmail({
  to,
  subject,
  html,
  replyTo,
}: {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}) {
  const { data, error } = await resend.emails.send({
    from: DEFAULT_FROM,
    to: [to],
    subject,
    html,
    ...(replyTo ? { replyTo } : {}),
  });

  if (error) {
    throw new Error(`Failed to send email: ${error.message}`);
  }

  return data;
}

export async function sendShareLinkEmail({
  to,
  careHomeName,
  patientName,
  shareUrl,
  expiresAt,
  recordId,
}: {
  to: string;
  careHomeName: string;
  patientName: string;
  shareUrl: string;
  expiresAt: string;
  recordId: string;
}) {
  const html = await render(
    ShareLinkEmail({
      careHomeName,
      patientName,
      shareUrl,
      expiresAt,
      recordId,
    }),
  );

  const data = await sendEmail({
    to,
    subject: "A seizure record has been shared with you",
    html,
  });

  console.log("Share link email sent:", data?.id, "to:", to);
  return data;
}

export async function sendShareRequestPendingEmail({
  to,
  careHomeName,
  staffName,
  patientName,
  recipientEmail,
  approvalsUrl,
}: {
  to: string;
  careHomeName: string;
  staffName: string;
  patientName: string;
  recipientEmail: string;
  approvalsUrl: string;
}) {
  const html = await render(
    ShareRequestPendingEmail({
      careHomeName,
      staffName,
      patientName,
      recipientEmail,
      approvalsUrl,
    }),
  );

  const data = await sendEmail({
    to,
    subject: `${staffName} wants to share a record at ${careHomeName}`,
    html,
  });

  console.log("Share request pending email sent:", data?.id, "to:", to);
  return data;
}

export async function sendShareRequestApprovedEmail({
  to,
  careHomeName,
  patientName,
  recipientEmail,
  recordUrl,
}: {
  to: string;
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  recordUrl: string;
}) {
  const html = await render(
    ShareRequestApprovedEmail({
      careHomeName,
      patientName,
      recipientEmail,
      recordUrl,
    }),
  );

  const data = await sendEmail({
    to,
    subject: "Your share request was approved",
    html,
  });

  console.log("Share request approved email sent:", data?.id, "to:", to);
  return data;
}

export async function sendShareRequestDeclinedEmail({
  to,
  careHomeName,
  patientName,
  recipientEmail,
  declineReason,
  recordUrl,
}: {
  to: string;
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  declineReason?: string | null;
  recordUrl: string;
}) {
  const html = await render(
    ShareRequestDeclinedEmail({
      careHomeName,
      patientName,
      recipientEmail,
      declineReason,
      recordUrl,
    }),
  );

  const data = await sendEmail({
    to,
    subject: "Your share request was declined",
    html,
  });

  console.log("Share request declined email sent:", data?.id, "to:", to);
  return data;
}

export async function sendShareRequestExpiredEmail({
  to,
  careHomeName,
  patientName,
  recipientEmail,
  recordUrl,
}: {
  to: string;
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  recordUrl: string;
}) {
  const html = await render(
    ShareRequestExpiredEmail({
      careHomeName,
      patientName,
      recipientEmail,
      recordUrl,
    }),
  );

  const data = await sendEmail({
    to,
    subject: "A share request expired unreviewed",
    html,
  });

  console.log("Share request expired email sent:", data?.id, "to:", to);
  return data;
}

export async function sendShareOtpEmail({
  to,
  careHomeName,
  otp,
  expiresInMinutes,
}: {
  to: string;
  careHomeName: string;
  otp: string;
  expiresInMinutes: number;
}) {
  const html = await render(
    ShareOtpEmail({ careHomeName, otp, expiresInMinutes }),
  );

  const data = await sendEmail({
    to,
    subject: "Your verification code",
    html,
  });

  console.log("Share OTP email sent:", data?.id, "to:", to);
  return data;
}

export async function sendInvitationEmail({
  to,
  careHomeName,
  inviterName,
  role,
  inviteUrl,
  expiresAt,
}: {
  to: string;
  careHomeName: string;
  inviterName: string;
  role: string;
  inviteUrl: string;
  expiresAt: string;
}) {
  const html = await render(
    InvitationEmail({ careHomeName, inviterName, role, inviteUrl, expiresAt }),
  );

  const data = await sendEmail({
    to,
    subject: `You're invited to join ${careHomeName} on Carpe Care`,
    html,
  });

  console.log("Invitation email sent:", data?.id, "to:", to);
  return data;
}

export async function sendOrganisationInviteEmail({
  to,
  organisationName,
  inviterName,
  inviteUrl,
  expiresAt,
}: {
  to: string;
  organisationName: string;
  inviterName: string;
  inviteUrl: string;
  expiresAt: string;
}) {
  const html = await render(
    OrganisationInviteEmail({
      organisationName,
      inviterName,
      inviteUrl,
      expiresAt,
    }),
  );

  const data = await sendEmail({
    to,
    subject: `You're invited to join ${organisationName} on Carpe Care`,
    html,
  });

  console.log("Organisation invite email sent:", data?.id, "to:", to);
  return data;
}

export async function sendHelpRequestEmail({
  fromName,
  fromEmail,
  message,
}: {
  fromName: string;
  fromEmail: string;
  message: string;
}) {
  const html = await render(HelpRequestEmail({ fromName, fromEmail, message }));

  const data = await sendEmail({
    to: SUPPORT_EMAIL,
    subject: `New help request from ${fromName}`,
    html,
    replyTo: fromEmail,
  });

  console.log("Help request email sent:", data?.id, "from:", fromEmail);
  return data;
}

export async function sendPlatformInviteEmail({
  to,
  inviterName,
  registerUrl,
}: {
  to: string;
  inviterName: string;
  registerUrl: string;
}) {
  const html = await render(PlatformInviteEmail({ inviterName, registerUrl }));

  const data = await sendEmail({
    to,
    subject: "You're invited to join Carpe Care",
    html,
  });

  console.log("Platform invite email sent:", data?.id, "to:", to);
  return data;
}
