import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { Prisma8Service } from './prisma8.service.js';

/**
 * Controller for application health checks.
 */
@AllowAnonymous()
@Controller('health')
export class HealthCheckController {
  private readonly logger = new Logger(HealthCheckController.name);

  constructor(private readonly prisma8: Prisma8Service) {}

  /**
   * Health check endpoint that verifies database connectivity.
   * @returns A status object indicating the service is healthy.
   */
  @Get()
  async check() {
    try {
      await this.prisma8.orm.public.User.limit(1).all();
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
