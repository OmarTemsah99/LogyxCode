import {
  Controller,
  Get,
  Inject,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { CoreRepositories } from '@logyx/core';
import { CORE_REPOSITORIES } from './core/core.tokens.js';

/**
 * Controller for application health checks.
 */
@AllowAnonymous()
@Controller('health')
export class HealthCheckController {
  private readonly logger = new Logger(HealthCheckController.name);

  constructor(
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  /**
   * Health check endpoint that verifies database connectivity.
   * @returns A status object indicating the service is healthy.
   */
  @Get()
  async check(): Promise<{ status: string; timestamp: string }> {
    try {
      await this.repos.users.list({ take: 1 });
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
