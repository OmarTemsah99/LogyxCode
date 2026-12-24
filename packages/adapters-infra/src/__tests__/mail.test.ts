import { describe, expect, it, jest } from '@jest/globals';
import type { LoggerPort } from '@logyx/core';
import type { Resend } from 'resend';
import { NoopConsoleMailAdapter } from '../mail/noop.js';
import { ResendMailAdapter } from '../mail/resend.js';

function createMockLogger(): jest.Mocked<LoggerPort> {
  return {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
}

describe('NoopConsoleMailAdapter', () => {
  it('logs links safely without leaking query tokens or throwing without an API key', async () => {
    const logger = createMockLogger();
    const adapter = new NoopConsoleMailAdapter({ logger });

    await expect(
      adapter.sendVerificationEmail(
        'user@example.com\r\nInjected',
        'https://app.logyxcode.dev/verify?token=secret-123',
        'Alice',
      ),
    ).resolves.toBeUndefined();

    await expect(
      adapter.sendPasswordResetEmail(
        'user@example.com',
        'https://app.logyxcode.dev/reset?token=reset-456',
      ),
    ).resolves.toBeUndefined();

    await expect(
      adapter.sendMail({
        to: 'user@example.com',
        subject: 'Hello',
        html: '<p>Hi</p>',
      }),
    ).resolves.toBeUndefined();

    expect(logger.info).toHaveBeenCalledTimes(3);
    const verifyMeta = logger.info.mock.calls[0]?.[1];
    expect(verifyMeta?.to).toBe('user@example.com Injected');
    expect(verifyMeta?.url).toBe('https://app.logyxcode.dev/verify?[redacted]');
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('secret-123');
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('reset-456');
  });

  it('uses console.info safely when no logger is passed', async () => {
    const spy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const adapter = new NoopConsoleMailAdapter();
      await adapter.sendMail({ to: 'a@b.test', subject: 'Ping', html: 'hi' });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('ResendMailAdapter', () => {
  it('degrades gracefully when apiKey is missing', async () => {
    const logger = createMockLogger();
    const adapter = new ResendMailAdapter({ logger });

    await adapter.sendVerificationEmail('a@b.test', 'https://example.test/verify?t=1');
    expect(logger.warn).toHaveBeenCalled();
  });

  it('escapes HTML and forwards messages through the Resend client', async () => {
    const logger = createMockLogger();
    const send = jest.fn(async () => ({ data: { id: 'msg_1' }, error: null }));
    const mockClient = { emails: { send } } as unknown as Resend;

    const adapter = new ResendMailAdapter({
      client: mockClient,
      from: 'noreply@logyxcode.dev',
      logger,
    });

    await adapter.sendPasswordResetEmail(
      'alice@example.com',
      'https://app.test/reset?a=1&b="x"',
      '<b>Alice</b>',
    );

    expect(send).toHaveBeenCalledTimes(1);
    const payload = (send.mock.calls[0] as unknown[])[0] as Record<string, string>;
    expect(payload.from).toBe('noreply@logyxcode.dev');
    expect(payload.html).toContain('&lt;b&gt;Alice&lt;/b&gt;');
    expect(payload.html).toContain('&amp;b=&quot;x&quot;');
    expect(logger.info).toHaveBeenCalledTimes(1);
  });

  it('logs an error when Resend returns an error response', async () => {
    const logger = createMockLogger();
    const send = jest.fn(async () => ({ data: null, error: { message: 'rate limited' } }));
    const mockClient = { emails: { send } } as unknown as Resend;
    const adapter = new ResendMailAdapter({ client: mockClient, logger });

    await adapter.sendMail({ to: 'a@b.test', subject: 'S', html: 'H' });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
