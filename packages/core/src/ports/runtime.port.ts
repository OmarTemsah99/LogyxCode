export interface IdGeneratorPort {
  cuid(): string;
  uuid(): string;
}

export interface ClockPort {
  now(): Date;
}

export interface LoggerPort {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}
