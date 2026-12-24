import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { LoggerPort, MailMessage, MailPort } from '@logyx/core';
import { NoopConsoleMailAdapter } from '@logyx/adapters-infra/mail/noop';
import { ResendMailAdapter } from '@logyx/adapters-infra/mail/resend';
import { MAIL_PORT } from '../core/core.tokens.js';

function createNestLogger(logger: Logger): LoggerPort {
  return {
    debug: (message) => logger.debug(message),
    info: (message) => logger.log(message),
    warn: (message) => logger.warn(message),
    error: (message) => logger.error(message),
  };
}

function createFallbackMailPort(logger: Logger): MailPort {
  const loggerPort = createNestLogger(logger);
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return new NoopConsoleMailAdapter({ logger: loggerPort });
  }
  const from =
    process.env.NODE_ENV === 'production'
      ? process.env.MAIL_FROM?.trim() || 'noreply@logyxcode.dev'
      : 'onboarding@resend.dev';
  return new ResendMailAdapter({
    apiKey,
    from,
    logLinks: process.env.NODE_ENV !== 'production',
    logger: loggerPort,
  });
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly mailPort: MailPort;

  constructor(@Optional() @Inject(MAIL_PORT) mailPort?: MailPort) {
    this.mailPort = mailPort ?? createFallbackMailPort(this.logger);
  }

  public async sendVerificationEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    try {
      await this.mailPort.sendVerificationEmail(to, url, name);
    } catch (error) {
      this.logger.error(`Failed to send verification email to ${to}: ${error}`);
    }
  }

  public async sendPasswordResetEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    try {
      await this.mailPort.sendPasswordResetEmail(to, url, name);
    } catch (error) {
      this.logger.error(
        `Failed to send password reset email to ${to}: ${error}`,
      );
    }
  }

  public async sendMail(message: MailMessage): Promise<void> {
    try {
      await this.mailPort.sendMail(message);
    } catch (error) {
      this.logger.error(`Failed to send email to ${message.to}: ${error}`);
    }
  }
}
