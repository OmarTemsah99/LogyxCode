import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import * as process from 'process';

@Injectable()
export class MailService {
  private resend: Resend | null = null;
  private readonly logger = new Logger(MailService.name);

  constructor() {
    const apiKey = process.env.RESEND_API_KEY;
    if (apiKey) {
      this.resend = new Resend(apiKey);
    } else {
      this.logger.warn(
        'RESEND_API_KEY is not defined. Email sending will be disabled.',
      );
    }
  }

  async sendVerificationEmail(to: string, url: string): Promise<void> {
    if (!this.resend) {
      this.logger.warn(
        `Email sending disabled. Verification Link for ${to}: ${url}`,
      );
      return;
    }

    try {
      const from =
        process.env.NODE_ENV === 'production'
          ? process.env.MAIL_FROM || 'noreply@logyxcode.dev'
          : 'onboarding@resend.dev';
      await this.resend.emails.send({
        from,
        to,
        subject: 'Verify your email address',
        html: `<p>Please click the link below to verify your email address. This link is valid for 1 hour.</p><p><a href="${url}">Verify Email</a></p>`,
      });
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`[DEV ONLY] Verification Link for ${to}: ${url}`);
      }
      this.logger.log(`Verification email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${to}: ${error}`);
    }
  }

  async sendPasswordResetEmail(to: string, url: string): Promise<void> {
    if (!this.resend) {
      this.logger.warn(
        `Email sending disabled. Password Reset Link for ${to}: ${url}`,
      );
      return;
    }

    try {
      const from =
        process.env.NODE_ENV === 'production'
          ? process.env.MAIL_FROM || 'noreply@logyxcode.dev'
          : 'onboarding@resend.dev';
      await this.resend.emails.send({
        from,
        to,
        subject: 'Reset your password',
        html: `<p>Please click the link below to reset your password. If you didn't request this, you can ignore this email.</p><p><a href="${url}">Reset Password</a></p>`,
      });
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`[DEV ONLY] Password Reset Link for ${to}: ${url}`);
      }
      this.logger.log(`Password reset email sent to ${to}`);
    } catch (error) {
      this.logger.error(
        `Failed to send password reset email to ${to}: ${error}`,
      );
    }
  }
}
