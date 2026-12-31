import nodemailer from "nodemailer";

export interface MailPayload {
  to: string;
  subject: string;
  text: string;
}

export function dispatchBackgroundEmail(payload: MailPayload): void {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS || !payload.to) return;

  void (async () => {
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || "smtp.gmail.com",
        port,
        secure: port === 465,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      await transporter.sendMail({
        from: process.env.SMTP_USER,
        to: payload.to,
        subject: payload.subject,
        text: payload.text
      });
    } catch (err: any) {
      console.error("Background email dispatch failed:", err?.message || err);
    }
  })();
}

export function buildCredentialsEmail(params: {
  fullName: string;
  roleLabel: string;
  loginId: string;
  email: string;
  tempPassword: string;
  portalPath: string;
  activationToken?: string | null;
  extraNote?: string;
}): MailPayload {
  const baseUrl = "https://gg-educore.web.app";
  const loginUrl = `${baseUrl}${params.portalPath}`;
  const activationNote = params.activationToken
    ? `\nActivation Token (valid for first-time activation): ${params.activationToken}`
    : "";

  return {
    to: params.email,
    subject: `[GG Educore] Your ${params.roleLabel} Credentials (${params.loginId})`,
    text:
      `Hi ${params.fullName},\n\n` +
      `Your GG Educore ${params.roleLabel} account has been provisioned.\n\n` +
      `Login URL: ${loginUrl}\n` +
      `Login ID: ${params.loginId}\n` +
      `Email: ${params.email}\n` +
      `Temporary Password: ${params.tempPassword}${activationNote}\n\n` +
      `Important Security Notice: You will be prompted to change your temporary password after first login.\n` +
      `${params.extraNote ? `\n${params.extraNote}\n` : ""}` +
      `\n— GG Educore Platform Team`
  };
}
