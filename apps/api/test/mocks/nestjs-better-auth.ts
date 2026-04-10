import { jest } from '@jest/globals';

export const AuthModule = {
  forRoot: jest.fn(() => ({ module: class MockAuthModule {} })),
};
export class AuthGuard {
  canActivate() {
    return true;
  }
}
export const Session = () => () => {};
export const AllowAnonymous = () => () => {};
export const AUTH_MODULE_OPTIONS_KEY = Symbol.for('AUTH_MODULE_OPTIONS');
export type UserSession = any;
