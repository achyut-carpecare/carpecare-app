import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail, emailStyles } from "./base";

interface ShareRequestExpiredEmailProps {
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  recordUrl: string;
}

export function ShareRequestExpiredEmail({
  careHomeName,
  patientName,
  recipientEmail,
  recordUrl,
}: ShareRequestExpiredEmailProps) {
  const preview = `A share request for ${patientName} expired without being reviewed.`;

  return (
    <BaseEmail preview={preview}>
      <Heading as="h1" style={emailStyles.h1}>
        A share request expired unreviewed
      </Heading>
      <Text style={emailStyles.text}>
        Nobody reviewed the request to share {patientName}&apos;s seizure record
        with <strong>{recipientEmail}</strong> at {careHomeName}
        within 7 days, so it&apos;s no longer flagged to share. The link was not
        sent.
      </Text>
      <Section style={emailStyles.buttonContainer}>
        <Button href={recordUrl} style={emailStyles.button}>
          View record
        </Button>
      </Section>
      <Text style={emailStyles.footer}>
        You&apos;re receiving this because you were involved in this share
        request at {careHomeName}. A new request can be submitted from the
        record if it&apos;s still needed.
      </Text>
    </BaseEmail>
  );
}
