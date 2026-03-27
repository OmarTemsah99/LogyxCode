import 'better-auth';

declare module 'better-auth' {
  interface User {
    settings?: string;
  }
}
