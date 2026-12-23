import nodemailer from "nodemailer";
import { getOrganizationSecure } from "@/lib/server/organization";

/**
 * Server-only helper to send email using configured SMTP settings.
 * Must NEVER be exported from a "use server" module.
 */
export async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}) {
  const config = await getOrganizationSecure();

  if (!config || !config.isEmailEnabled || !config.smtpHost) {
    console.warn("Email service is disabled or not configured.");
    return null;
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPassword,
    },
  });

  return await transporter.sendMail({
    from: `"${config.smtpFromName}" <${config.smtpFromEmail}>`,
    to,
    subject,
    text,
    html,
  });
}
