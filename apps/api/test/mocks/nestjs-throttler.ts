export const Throttle = () => () => {};
export const SkipThrottle = () => () => {};
export class ThrottlerGuard {
  constructor(
    public options?: any,
    public storageService?: any,
    public reflector?: any,
  ) {}
  canActivate() {
    return true;
  }
  getRequestResponse(_context: any): any {
    return { req: {}, res: {} };
  }
  protected async throwThrottlingException(
    _context: any,
    _throttlerLimitDetail: any,
  ): Promise<void> {
    throw new ThrottlerException();
  }
}
export class ThrottlerException extends Error {}
export const ThrottlerModule = {
  forRoot: () => ({ module: class MockThrottlerModule {} }),
  forRootAsync: () => ({ module: class MockThrottlerModule {} }),
};
