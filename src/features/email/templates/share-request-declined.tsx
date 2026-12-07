import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail, emailStyles } from "./base";

interface ShareRequestDeclinedEmailProps {
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  declineReason?: string | null;
  recordUrl: string;
}

export function ShareRequestDeclinedEmail({
  careHomeName,
  patientName,
  recipientEmail,
  declineReason,
  recordUrl,
}: ShareRequestDeclinedEmailProps) {
  const preview = `Your share request for ${patientName} was declined.`;

  return (
    <BaseEmail preview={preview}>
      <Heading as="h1" style={emailStyles.h1}>
        Your share request was declined
      </Heading>
      <Text style={emailStyles.text}>
        An admin at {careHomeName} declined your request to share {patientName}
        &apos;s seizure record with <strong>{recipientEmail}</strong>. The link
        was not sent.
      </Text>
      {declineReason && (
        <Text style={{ ...emailStyles.text, margin: "0 0 16px 0" }}>
          Reason given: <em>{declineReason}</em>
        </Text>
      )}
      <Section style={emailStyles.buttonContainer}>
        <Button href={recordUrl} style={emailStyles.button}>
          View record
        </Button>
      </Section>
      <Text style={emailStyles.footer}>
        You&apos;re receiving this because you requested this share at{" "}
        {careHomeName}. You can submit a new request from the record if needed.
      </Text>
    </BaseEmail>
  );
}
