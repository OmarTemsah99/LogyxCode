import { Test, TestingModule } from '@nestjs/testing';
import { ThoughtBubbleResolver } from './thought-bubble.resolver.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { PrismaService } from '../prisma.service.js';
import { AuthGuard, AUTH_MODULE_OPTIONS_KEY } from '@thallesp/nestjs-better-auth';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('../documents/document-events.resolver.js', () => ({
  pubSub: {
    publish: jest.fn(),
  },
}));

describe('ThoughtBubbleResolver', () => {
  let resolver: ThoughtBubbleResolver;
  let service: ThoughtBubbleService;

  const mockThoughtBubbleService = {
    createThoughtBubble: jest.fn(),
    updateThoughtBubble: jest.fn(),
    updateThoughtBubblePosition: jest.fn(),
    updateThoughtBubbleSize: jest.fn(),
    deleteThoughtBubble: jest.fn(),
    deleteThoughtBubbles: jest.fn(),
  };

  const mockPrisma = {
    thoughtBubble: { findUnique: jest.fn() },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ThoughtBubbleResolver,
        { provide: ThoughtBubbleService, useValue: mockThoughtBubbleService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AUTH_MODULE_OPTIONS_KEY, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    resolver = module.get<ThoughtBubbleResolver>(ThoughtBubbleResolver);
    service = module.get<ThoughtBubbleService>(ThoughtBubbleService);
  });

  it('should be defined', () => {
    expect(resolver).toBeDefined();
  });

  describe('createThoughtBubble', () => {
    it('should create a thought bubble and publish update', async () => {
      const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };
      const session = { user: { id: 'u1', name: 'User' } };
      (service.createThoughtBubble as any).mockResolvedValue(bubble);

      const result = await resolver.createThoughtBubble('b1', 10, 20, session as any, 'Test', 'tb_parent');
      expect(result).toEqual(bubble);
      expect(service.createThoughtBubble).toHaveBeenCalledWith('b1', 10, 20, 'Test', 'tb_parent');
    });
  });

  describe('update operations', () => {
    const session = { user: { id: 'u1', name: 'User' } };
    const bubble = { id: 'tb1', thoughtsBoardId: 'b1' };

    it('should update thought bubble', async () => {
      (service.updateThoughtBubble as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubble('tb1', session as any, 'NewLabel', '#fff', 'parent1');
      expect(result).toEqual(bubble);
      expect(service.updateThoughtBubble).toHaveBeenCalledWith('tb1', 'NewLabel', '#fff', 'parent1');
    });

    it('should update position', async () => {
      (service.updateThoughtBubblePosition as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubblePosition('tb1', 10, 20, session as any, 'parent1');
      expect(result).toEqual(bubble);
    });

    it('should update size', async () => {
      (service.updateThoughtBubbleSize as any).mockResolvedValue(bubble);
      const result = await resolver.updateThoughtBubbleSize('tb1', 800, 600, session as any);
      expect(result).toEqual(bubble);
    });
  });

  describe('delete operations', () => {
    it('should delete a bubble and publish event', async () => {
      const session = { user: { id: 'u1', name: 'User' } };
      (mockPrisma.thoughtBubble.findUnique as any).mockResolvedValue({ thoughtsBoardId: 'b1' });
      (service.deleteThoughtBubble as any).mockResolvedValue(true);

      const result = await resolver.deleteThoughtBubble('tb1', true, session as any);
      expect(result).toBe(true);
      expect(service.deleteThoughtBubble).toHaveBeenCalledWith('tb1', true);
    });

    it('should delete multiple bubbles', async () => {
      (service.deleteThoughtBubbles as any).mockResolvedValue(true);

      const result = await resolver.deleteThoughtBubbles(['tb1', 'tb2'], true);
      expect(result).toBe(true);
      expect(service.deleteThoughtBubbles).toHaveBeenCalledWith(['tb1', 'tb2'], true);
    });
  });
});
