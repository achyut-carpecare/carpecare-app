import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail, emailStyles } from "./base";

interface ShareRequestApprovedEmailProps {
  careHomeName: string;
  patientName: string;
  recipientEmail: string;
  recordUrl: string;
}

export function ShareRequestApprovedEmail({
  careHomeName,
  patientName,
  recipientEmail,
  recordUrl,
}: ShareRequestApprovedEmailProps) {
  const preview = `Your share request for ${patientName} was approved and sent to ${recipientEmail}.`;

  return (
    <BaseEmail preview={preview}>
      <Heading as="h1" style={emailStyles.h1}>
        Your share request was approved
      </Heading>
      <Text style={emailStyles.text}>
        An admin at {careHomeName} approved your request to share {patientName}
        &apos;s seizure record. The secure link has been emailed to{" "}
        <strong>{recipientEmail}</strong>.
      </Text>
      <Section style={emailStyles.buttonContainer}>
        <Button href={recordUrl} style={emailStyles.button}>
          View record
        </Button>
      </Section>
      <Text style={emailStyles.footer}>
        You&apos;re receiving this because you requested this share at{" "}
        {careHomeName}.
      </Text>
    </BaseEmail>
  );
}
