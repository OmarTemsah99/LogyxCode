export type DomainErrorCode =
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'CAPABILITY_DENIED';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;
  public readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    code: DomainErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>,
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Resource not found', details?: Readonly<Record<string, unknown>>) {
    super('NOT_FOUND', message, details);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Unauthorized', details?: Readonly<Record<string, unknown>>) {
    super('UNAUTHORIZED', message, details);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Forbidden', details?: Readonly<Record<string, unknown>>) {
    super('FORBIDDEN', message, details);
  }
}

export class ValidationError extends DomainError {
  constructor(message = 'Validation failed', details?: Readonly<Record<string, unknown>>) {
    super('VALIDATION_ERROR', message, details);
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'Conflict', details?: Readonly<Record<string, unknown>>) {
    super('CONFLICT', message, details);
  }
}

export class CapabilityDeniedError extends DomainError {
  constructor(
    pluginId: string,
    capability: string,
    message?: string,
  ) {
    super(
      'CAPABILITY_DENIED',
      message ?? `Plugin '${pluginId}' lacks required capability '${capability}'`,
      { pluginId, capability },
    );
  }
}
