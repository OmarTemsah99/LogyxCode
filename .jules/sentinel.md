# Sentinel Journal

## YYYY-MM-DD — Unauthenticated GraphQL Resolvers

**Type**: pattern
**File(s)**: apps/api/src/users/users.resolver.ts
**Vulnerability**: The `UsersResolver` was annotated with a class-level `@AllowAnonymous()` without explicitly applying `@UseGuards(AuthGuard)` to sensitive operations. This exposed endpoints such as `findAll`, `findOne`, and `createUser` to unauthenticated queries.
**Learning**: In NestJS and GraphQL, applying `@AllowAnonymous()` at the class level effectively overrides any global authentication guards for all methods in the class, unless they are explicitly re-secured. This is a common pattern that can easily lead to data leakage or unauthorized data manipulation if sensitive methods inside the class are forgotten.
**Prevention**: Avoid using `@AllowAnonymous()` at the class level if the class contains sensitive operations. Instead, apply it selectively to individual methods that truly require public access (e.g., onboarding endpoints), or explicitly apply `@UseGuards(AuthGuard)` to every method that requires protection.
