import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';

/**
 * Controller for application health checks.
 */
@AllowAnonymous()
@Controller('health')
export class HealthCheckController {
  /**
   * Simple health check endpoint.
   * @returns A status object indicating the service is healthy.
   */
  @Get()
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
