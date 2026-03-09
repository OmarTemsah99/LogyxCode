import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import { GqlExecutionContext } from '@nestjs/graphql';

@Injectable()
export class GqlThrottlerGuard extends ThrottlerGuard {
  getRequestResponse(context: ExecutionContext) {
    const gqlCtx = GqlExecutionContext.create(context);
    const ctx = gqlCtx.getContext();
    return { req: ctx.req, res: ctx.res };
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: any,
  ): Promise<void> {
    const res = this.getRequestResponse(context).res;
    if (res && res.header) {
      res.header(
        'Retry-After',
        Math.ceil(Number(throttlerLimitDetail.timeToExpiry)),
      );
    }
    // Throw standard exception that translates to 429
    throw new ThrottlerException();
  }
}
