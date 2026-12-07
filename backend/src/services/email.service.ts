import nodemailer from 'nodemailer';
import { env } from '../config/env';

export type VerificationPurpose = 'register' | 'password_reset';

export interface EmailDeliveryResult {
  deliveredVia: 'smtp' | 'preview';
  previewCode?: string;
}

export const emailService = {
  isSmtpConfigured(): boolean {
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  },

  async sendVerificationCode(params: {
    to: string;
    code: string;
    purpose: VerificationPurpose;
    recipientName?: string;
  }): Promise<EmailDeliveryResult> {
    const subject =
      params.purpose === 'register'
        ? 'Your FinTrack account verification code'
        : 'Your FinTrack password reset code';

    const greeting = params.recipientName ? `Hi ${params.recipientName},` : 'Hello,';
    const actionLine =
      params.purpose === 'register'
        ? 'Use the 6-digit verification code below to finish creating your FinTrack account:'
        : 'Use the 6-digit verification code below to reset your FinTrack password:';

    const text = `${greeting}\n\n${actionLine}\n\n${params.code}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this message.\n\n— FinTrack`;

    const html = `
      <div style="font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #18181B; background: #FAF9F6; border: 1px solid #E6E4DD; border-radius: 12px;">
        <p style="margin: 0 0 12px; font-size: 14px; font-weight: 700; color: #14532D;">FinTrack</p>
        <p style="margin: 0 0 10px; font-size: 14px;">${greeting}</p>
        <p style="margin: 0 0 18px; font-size: 14px; color: #57534E;">${actionLine}</p>
        <div style="margin: 0 0 18px; padding: 14px 18px; background: #FFFFFF; border: 1px solid #DCD9D0; border-radius: 8px; text-align: center; font-family: monospace; font-size: 26px; font-weight: 700; letter-spacing: 6px; color: #18181B;">
          ${params.code}
        </div>
        <p style="margin: 0; font-size: 12px; color: #6B6963;">This code expires in 10 minutes.</p>
      </div>
    `;

    if (this.isSmtpConfigured()) {
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: {
          user: env.SMTP_USER.trim(),
          pass: env.SMTP_PASS.replace(/\s+/g, ''),
        },
      });

      await transporter.sendMail({
        from: env.SMTP_FROM,
        to: params.to,
        subject,
        text,
        html,
      });

      return { deliveredVia: 'smtp' };
    }

    console.log(`[Email Preview] ${params.purpose} code for ${params.to}: ${params.code}`);
    return {
      deliveredVia: 'preview',
      previewCode: params.code,
    };
  },
};
