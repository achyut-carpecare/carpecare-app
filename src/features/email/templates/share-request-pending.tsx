import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail, emailStyles } from "./base";

interface ShareRequestPendingEmailProps {
  careHomeName: string;
  staffName: string;
  patientName: string;
  recipientEmail: string;
  approvalsUrl: string;
}

export function ShareRequestPendingEmail({
  careHomeName,
  staffName,
  patientName,
  recipientEmail,
  approvalsUrl,
}: ShareRequestPendingEmailProps) {
  const preview = `${staffName} wants to share a seizure record for ${patientName} - review needed.`;

  return (
    <BaseEmail preview={preview}>
      <Heading as="h1" style={emailStyles.h1}>
        A share request needs your review
      </Heading>
      <Text style={emailStyles.text}>
        {staffName} at {careHomeName} wants to share {patientName}
        &apos;s seizure record with <strong>{recipientEmail}</strong>. The link
        won&apos;t go out until an admin approves or declines it.
      </Text>
      <Section style={emailStyles.buttonContainer}>
        <Button href={approvalsUrl} style={emailStyles.button}>
          Review request
        </Button>
      </Section>
      <Text style={emailStyles.footer}>
        You&apos;re receiving this because you&apos;re an admin at{" "}
        {careHomeName}. This request expires on its own if nobody reviews it
        within 7 days.
      </Text>
    </BaseEmail>
  );
}
