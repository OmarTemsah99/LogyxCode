import { Injectable, ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerException } from '@nestjs/throttler';
import { GqlExecutionContext } from '@nestjs/graphql';

@Injectable()
export class GqlThrottlerGuard extends ThrottlerGuard {
  getRequestResponse(context: ExecutionContext) {
    const contextType = context.getType() as string;
    if (contextType === 'graphql') {
      const gqlCtx = GqlExecutionContext.create(context);
      const ctx = gqlCtx.getContext();

      let req = ctx?.req;
      if (!req) {
        req = { headers: {} };
      } else if (!req.headers) {
        req.headers = {};
      }

      let res = ctx?.res;
      if (!res || typeof res.header !== 'function') {
        res = {
          header: () => {},
          setHeader: () => {},
        };
      }

      return { req, res };
    }
    const http = context.switchToHttp();
    return { req: http.getRequest(), res: http.getResponse() };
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
