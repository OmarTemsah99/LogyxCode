import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';
import {
  CapabilityDeniedError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@logyx/core';

export function mapDomainErrorToNest(error: unknown): never {
  if (error instanceof NotFoundError) {
    throw new NotFoundException(error.message);
  }
  if (
    error instanceof ForbiddenError ||
    error instanceof CapabilityDeniedError
  ) {
    throw new ForbiddenException(error.message);
  }
  if (error instanceof ValidationError) {
    throw new BadRequestException(error.message);
  }
  if (error instanceof UnauthorizedError) {
    throw new GraphQLError(error.message, {
      extensions: { code: 'UNAUTHORIZED' },
    });
  }
  if (error instanceof ConflictError) {
    throw new GraphQLError(error.message, {
      extensions: { code: 'CONFLICT' },
    });
  }
  throw error;
}
