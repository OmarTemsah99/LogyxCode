import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { randomBytes, createHash } from 'crypto';

@Injectable()
export class ApiKeysService {
  constructor(private prisma: PrismaService) {}

  async createApiKey(userId: string, name: string, expiresAt?: Date) {
    const rawKey = 'lyx_live_' + randomBytes(32).toString('base64url');
    const keyHash = createHash('sha256').update(rawKey).digest('hex');
    const prefix = rawKey.slice(0, 16); // "lyx_live_XXXXXXX"

    const apiKey = await this.prisma.apiKey.create({
      data: {
        name,
        keyHash,
        prefix,
        userId,
        expiresAt,
      },
    });

    return {
      ...apiKey,
      key: rawKey,
    };
  }

  async listApiKeys(userId: string) {
    return this.prisma.apiKey.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeApiKey(userId: string, id: string) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: { id, userId },
    });

    if (!apiKey) {
      throw new Error('API Key not found');
    }

    await this.prisma.apiKey.delete({
      where: { id },
    });

    return true;
  }

  async verifyApiKey(rawKey: string) {
    const keyHash = createHash('sha256').update(rawKey).digest('hex');

    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            image: true,
            emailVerified: true,
          },
        },
      },
    });

    if (!apiKey) {
      return null;
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return null;
    }

    return apiKey;
  }
}
