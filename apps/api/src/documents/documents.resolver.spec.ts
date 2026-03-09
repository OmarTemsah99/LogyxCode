import { Test, TestingModule } from '@nestjs/testing';
import { DocumentsResolver } from './documents.resolver.js';
import { DocumentsService } from './documents.service.js';
import { PresenceService } from './presence.service.js';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('DocumentsResolver', () => {
  let resolver: DocumentsResolver;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsResolver,
        {
          provide: DocumentsService,
          useValue: {},
        },
        {
          provide: PresenceService,
          useValue: {
            getLock: jest.fn(),
            removePresence: jest.fn(),
          },
        },
      ],
    }).compile();

    resolver = module.get<DocumentsResolver>(DocumentsResolver);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });
});
