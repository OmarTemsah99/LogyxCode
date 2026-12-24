import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { GraphQLError } from 'graphql';
import {
  CapabilityDeniedError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@logyx/core';
import { mapDomainErrorToNest } from '../error-mapper.js';

describe('mapDomainErrorToNest', () => {
  it('should map NotFoundError to NotFoundException', () => {
    expect(() => mapDomainErrorToNest(new NotFoundError('missing'))).toThrow(
      NotFoundException,
    );
  });

  it('should map ForbiddenError and CapabilityDeniedError to ForbiddenException', () => {
    expect(() => mapDomainErrorToNest(new ForbiddenError('denied'))).toThrow(
      ForbiddenException,
    );
    expect(() =>
      mapDomainErrorToNest(new CapabilityDeniedError('plugin.a', 'mail')),
    ).toThrow(ForbiddenException);
  });

  it('should map ValidationError to BadRequestException', () => {
    expect(() => mapDomainErrorToNest(new ValidationError('bad input'))).toThrow(
      BadRequestException,
    );
  });

  it('should map UnauthorizedError to GraphQLError with UNAUTHORIZED code', () => {
    try {
      mapDomainErrorToNest(new UnauthorizedError('no auth'));
      throw new Error('Expected mapDomainErrorToNest to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(GraphQLError);
      expect((error as GraphQLError).extensions.code).toBe('UNAUTHORIZED');
    }
  });

  it('should map ConflictError to GraphQLError with CONFLICT code', () => {
    try {
      mapDomainErrorToNest(new ConflictError('duplicate'));
      throw new Error('Expected mapDomainErrorToNest to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(GraphQLError);
      expect((error as GraphQLError).extensions.code).toBe('CONFLICT');
    }
  });

  it('should rethrow unknown errors untouched', () => {
    const raw = new TypeError('unexpected');
    expect(() => mapDomainErrorToNest(raw)).toThrow(raw);
  });
});
