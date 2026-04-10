import { Test, TestingModule } from '@nestjs/testing';
import { UploadsResolver } from './uploads.resolver.js';
import { UploadsService } from './uploads.service.js';
import { UploadContext } from '@prisma/client';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PrismaService } from '../prisma.service.js';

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
    process.env.PROJECT_URL = 'http://localhost:54321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock_key';
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadsResolver,
        { provide: UploadsService, useValue: mockUploadsService },
        { provide: PrismaService, useValue: {} },
        { provide: Symbol.for('AUTH_MODULE_OPTIONS'), useValue: {} },
      ],
    }).compile();

    resolver = module.get<UploadsResolver>(UploadsResolver);
    service = module.get<UploadsService>(UploadsService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  it('should call service.getPresignedUploadUrl', async () => {
    const session = { user: { id: 'user1' } };
    await resolver.getUploadUrl(
      session as any,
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
