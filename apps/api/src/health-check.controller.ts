import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { PrismaService } from './prisma.service.js';

/**
 * Controller for application health checks.
 */
@AllowAnonymous()
@Controller('health')
export class HealthCheckController {
  private readonly logger = new Logger(HealthCheckController.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Health check endpoint that verifies database connectivity.
   * @returns A status object indicating the service is healthy.
   */
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', timestamp: new Date().toISOString() };
    } catch (error) {
      this.logger.error('Health check failed: Database unreachable', error);
      throw new ServiceUnavailableException({
        status: 'error',
        message: 'Database unreachable',
        timestamp: new Date().toISOString(),
      });
    }
  }
}
