import type { LoggerPort, MailMessage, MailPort } from '@logyx/core';

export interface NoopConsoleMailAdapterOptions {
  readonly logger?: LoggerPort;
}

function sanitizeLogText(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ');
}

function redactUrlForLog(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.search) {
      parsed.search = '?[redacted]';
    }
    return parsed.toString();
  } catch {
    return sanitizeLogText(rawUrl);
  }
}

const defaultConsoleLogger: LoggerPort = {
  debug: (message, meta) => console.debug(message, meta ?? ''),
  info: (message, meta) => console.info(message, meta ?? ''),
  warn: (message, meta) => console.warn(message, meta ?? ''),
  error: (message, meta) => console.error(message, meta ?? ''),
};

export class NoopConsoleMailAdapter implements MailPort {
  private readonly logger: LoggerPort;

  constructor(options: NoopConsoleMailAdapterOptions = {}) {
    this.logger = options.logger ?? defaultConsoleLogger;
  }

  public async sendVerificationEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    this.logger.info('Email sending disabled (noop): verification email', {
      to: sanitizeLogText(to),
      name: name ? sanitizeLogText(name) : undefined,
      url: redactUrlForLog(url),
    });
  }

  public async sendPasswordResetEmail(
    to: string,
    url: string,
    name?: string,
  ): Promise<void> {
    this.logger.info('Email sending disabled (noop): password reset email', {
      to: sanitizeLogText(to),
      name: name ? sanitizeLogText(name) : undefined,
      url: redactUrlForLog(url),
    });
  }

  public async sendMail(message: MailMessage): Promise<void> {
    this.logger.info('Email sending disabled (noop): mail message', {
      to: sanitizeLogText(message.to),
      subject: sanitizeLogText(message.subject),
      from: message.from ? sanitizeLogText(message.from) : undefined,
    });
  }
}
