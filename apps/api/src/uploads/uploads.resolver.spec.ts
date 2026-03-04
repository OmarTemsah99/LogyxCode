import { Test, TestingModule } from '@nestjs/testing';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsService } from './uploads.service.js';
import { UploadContext } from '@prisma/client';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('UploadsResolver', () => {
  let resolver: UploadsResolver;
  let service: UploadsService;

  const mockUploadsService = {
    getPresignedUploadUrl: jest.fn(),
    confirmUpload: jest.fn(),
    deleteUpload: jest.fn(),
    documentAttachments: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsResolver,
        { provide: UploadsService, useValue: mockUploadsService },
      ],
    }).compile();

    resolver = module.get<UploadsResolver>(UploadsResolver);
    service = module.get<UploadsService>(UploadsService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  it('should call service.getPresignedUploadUrl', async () => {
    const session = { user: { id: 'user1' } } as unknown as UserSession;
    await resolver.getUploadUrl(
      session,
      'file.jpg',
      'image/jpeg',
      1024,
      UploadContext.USER_AVATAR,
    );
    expect(service.getPresignedUploadUrl).toHaveBeenCalledWith('user1', {
      filename: 'file.jpg',
      mimeType: 'image/jpeg',
      size: 1024,
      context: UploadContext.USER_AVATAR,
    });
  });
});
