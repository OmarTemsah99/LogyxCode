import { Resend } from 'resend';
import type { LoggerPort, MailMessage, MailPort } from '@logyx/core';

export interface ResendMailAdapterOptions {
  readonly apiKey?: string;
  readonly from?: string;
  readonly logger?: LoggerPort;
  readonly logLinks?: boolean;
  readonly client?: Resend;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeLogText(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ');
}

function buildGreeting(name?: string): string {
  if (!name) {
    return '';
  }
  return `<p>Hi ${escapeHtml(name)},</p>`;
}

export class ResendMailAdapter implements MailPort {
  private readonly resend: Resend | null;
  private readonly from: string;
  private readonly logger?: LoggerPort;
  private readonly logLinks: boolean;

  constructor(options: ResendMailAdapterOptions = {}) {
    this.from = options.from ?? 'onboarding@resend.dev';
    this.logger = options.logger;
    this.logLinks = options.logLinks ?? false;

    if (options.client) {
      this.resend = options.client;
    } else if (options.apiKey) {
      this.resend = new Resend(options.apiKey);
    } else {
      this.resend = null;
      this.logger?.warn('RESEND_API_KEY is not defined. Email sending will be disabled.');
    }
  }

  public async sendVerificationEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    const safeUrl = escapeHtml(url);
    await this.sendMail({
      to,
      subject: 'Verify your email address',
      html: `${buildGreeting(name)}<p>Please click the link below to verify your email address. This link is valid for 1 hour.</p><p><a href="${safeUrl}">Verify Email</a></p>`,
      text: `Verify your email address: ${url}`,
    });

    if (this.logLinks) {
      this.logger?.warn(
        `[DEV ONLY] Verification Link for ${sanitizeLogText(to)}: ${sanitizeLogText(url)}`,
      );
    }
  }

  public async sendPasswordResetEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    const safeUrl = escapeHtml(url);
    await this.sendMail({
      to,
      subject: 'Reset your password',
      html: `${buildGreeting(name)}<p>Please click the link below to reset your password. If you didn't request this, you can ignore this email.</p><p><a href="${safeUrl}">Reset Password</a></p>`,
      text: `Reset your password: ${url}`,
    });

    if (this.logLinks) {
      this.logger?.warn(
        `[DEV ONLY] Password Reset Link for ${sanitizeLogText(to)}: ${sanitizeLogText(url)}`,
      );
    }
  }

  public async sendMail(message: MailMessage): Promise<void> {
    if (!this.resend) {
      this.logger?.warn(
        `Email sending disabled. Skipped '${sanitizeLogText(message.subject)}' to ${sanitizeLogText(message.to)}`,
      );
      return;
    }

    const result = await this.resend.emails.send({
      from: message.from ?? this.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });

    if (result.error) {
      this.logger?.error(
        `Failed to send email '${sanitizeLogText(message.subject)}' to ${sanitizeLogText(message.to)}: ${result.error.message}`,
      );
      return;
    }

    this.logger?.info(
      `Email '${sanitizeLogText(message.subject)}' sent to ${sanitizeLogText(message.to)}`,
    );
  }
}
