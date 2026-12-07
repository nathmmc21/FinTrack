import nodemailer from 'nodemailer';
import { env } from '../config/env';

export type VerificationPurpose = 'register' | 'password_reset';

export interface EmailDeliveryResult {
  deliveredVia: 'webhook' | 'brevo' | 'resend' | 'smtp' | 'preview';
  previewCode?: string;
  fallbackReason?: string;
}

function parseFromHeader(from: string): { name: string; email: string } {
  const match = from.match(/^\s*(?:"?([^"]*)"?\s*)?<([^>]+)>\s*$/);
  if (match) {
    return { name: (match[1] || 'FinTrack').trim(), email: match[2].trim() };
  }
  return { name: 'FinTrack', email: from.trim() };
}

export const emailService = {
  isEmailConfigured(): boolean {
    return Boolean(
      env.EMAIL_WEBHOOK_URL ||
        env.BREVO_API_KEY ||
        env.RESEND_API_KEY ||
        (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS)
    );
  },

  isSmtpConfigured(): boolean {
    return this.isEmailConfigured();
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

    // 1. HTTPS Webhook (e.g., Google Apps Script Gmail Web App) — works on Render Free Tier (port 443)
    if (env.EMAIL_WEBHOOK_URL) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(env.EMAIL_WEBHOOK_URL, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            secret: env.EMAIL_WEBHOOK_SECRET,
            to: params.to,
            subject,
            text,
            html,
          }),
          signal: controller.signal,
        });
        const raw = await res.text();
        let parsed: { ok?: boolean; error?: string } | null = null;
        try {
          parsed = raw ? JSON.parse(raw) : null;
        } catch {
          parsed = null;
        }
        if (!res.ok || (parsed && parsed.ok === false)) {
          throw new Error(parsed?.error || `Webhook HTTP ${res.status}`);
        }
        return { deliveredVia: 'webhook' };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn('[Email] Webhook delivery failed, falling back to preview mode:', message);
        return {
          deliveredVia: 'preview',
          previewCode: params.code,
          fallbackReason: `Email webhook failed (${message}).`,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    // 2. Brevo HTTPS API — works on Render Free Tier (port 443)
    if (env.BREVO_API_KEY) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': env.BREVO_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: parseFromHeader(env.SMTP_FROM),
            to: [{ email: params.to, ...(params.recipientName ? { name: params.recipientName } : {}) }],
            subject,
            htmlContent: html,
            textContent: text,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Brevo HTTP ${res.status}`);
        }
        return { deliveredVia: 'brevo' };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn('[Email] Brevo delivery failed, falling back to preview mode:', message);
        return {
          deliveredVia: 'preview',
          previewCode: params.code,
          fallbackReason: `Brevo email failed (${message}).`,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    // 3. Resend HTTPS API — works on Render Free Tier (port 443)
    if (env.RESEND_API_KEY) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: env.SMTP_FROM,
            to: [params.to],
            subject,
            html,
            text,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`Resend HTTP ${res.status}`);
        }
        return { deliveredVia: 'resend' };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn('[Email] Resend delivery failed, falling back to preview mode:', message);
        return {
          deliveredVia: 'preview',
          previewCode: params.code,
          fallbackReason: `Resend email failed (${message}).`,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    // 4. Direct SMTP with short timeout & preview fallback (Render Free Tier blocks ports 25/465/587)
    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      try {
        const transporter = nodemailer.createTransport({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_PORT === 465,
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 7000,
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
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn('[Email] SMTP delivery failed, falling back to preview mode:', message);
        return {
          deliveredVia: 'preview',
          previewCode: params.code,
          fallbackReason:
            'Direct SMTP timed out or was blocked (Render Free Tier blocks ports 25/465/587). Use EMAIL_WEBHOOK_URL (Google Apps Script) or BREVO_API_KEY over HTTPS.',
        };
      }
    }

    console.log(`[Email Preview] ${params.purpose} code for ${params.to}: ${params.code}`);
    return {
      deliveredVia: 'preview',
      previewCode: params.code,
    };
  },
};
