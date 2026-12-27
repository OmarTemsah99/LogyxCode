---
trigger: glob
globs: "**/apps/api/**, **/packages/core/**"
---

# LogyxCode – Backend API Rules (`apps/api`)

## 1. Technology Boundaries (Rule §3)

- **Framework**: NestJS 12.x.
- **Port**: Default listener is strictly **Port 8000** (`PORT=8000`).
- **API Paradigm**: **GraphQL ONLY** (Apollo Server / `@nestjs/apollo` code-first). REST endpoints are strictly forbidden.
- **Database Access**: Prisma 8.x via `@prisma/orm-postgres`. Direct raw SQL queries bypassing Prisma are forbidden unless pre-approved for specific read optimizations or Better Auth pool management.
- **Module System**: Node.js ECMAScript Modules (`"type": "module"`).

---

## 2. Mandatory ESM Import Rule

> [!CRITICAL]
> **All local and relative imports in BOTH `apps/api/src/**` AND `packages/*/src/**` MUST explicitly include the `.js` file extension.**
> This applies to services, resolvers, entities, DTOs, guards, interceptors, repositories, plugins, ports, adapters, and utilities.

- ✅ **Correct**:
  ```typescript
  import { UsersService } from './users.service.js';
  import { User } from './entities/user.entity.js';
  import { CreateUserInput } from './dto/create-user.input.js';
  ```
- ❌ **Forbidden**:
  ```typescript
  import { UsersService } from './users.service';
  import { User } from './entities/user.entity';
  ```

_External package imports (e.g., `@nestjs/common`, `better-auth`) are imported by package name as standard._

---

## 3. Architecture & Layering

```
GraphQL Resolvers (Thin, transport/args only)
       │
       ▼
NestJS Services / Core Command Gateway (apps/api/src/core/)
       │
       ▼
@logyx/core Hexagonal Kernel & First-Party Plugins (ports + domain logic)
       │
       ▼
Persistence & Infra Adapters (@logyx/adapter-prisma-postgres, @logyx/adapters-infra, PrismaService)
```

1. **Thin Resolvers**:
   - Resolvers must only unpack GraphQL arguments, build `ActorContext`, delegate execution to services or the `@logyx/core` command bus (`core.module.ts`, `plugin-gateway.resolver.ts`), and return typed entities.
   - Business validation, access verification, and mutations must live in dedicated service classes or `@logyx/core` plugins.
   - Map `@logyx/core` domain errors consistently to GraphQL/NestJS exceptions through `apps/api/src/core/error-mapper.ts`.
2. **Hexagonal Kernel & Real-Time Board Serialization**:
   - Shared domain use cases belong in `packages/core/src/plugins/` behind explicit port interfaces (`packages/core/src/ports/`) so API and desktop runtimes share identical logic.
   - Real-time canvas writes in `packages/core/src/plugins/board-elements/` MUST go through the serialized `BoardRoomManager` (`board-room.manager.ts`), which coalesces rapid room mutations, maintains per-board room state, and broadcasts `clientId` and ephemeral `liveTransforms`.
   - Register graceful teardown via plugin `onShutdown()` hooks (`board-elements.plugin.ts` calls `await roomManager.shutdown()`); `apps/api/src/core/core.module.ts` invokes `await this.kernel.shutdown()` during NestJS application shutdown so buffered room writes flush cleanly before exit.
3. **One Concern Per File**:
   - Do not bundle entities, DTOs, resolvers, and services in a single file. Keep them strictly modularized:
     - `*.resolver.ts`
     - `*.service.ts`
     - `*.module.ts`
     - `dto/*.input.ts` / `dto/*.args.ts`
     - `entities/*.entity.ts`
4. **Complexity Limits**:
   - Maximum cyclomatic complexity: **10**.
   - Maximum nesting depth: **3 levels**.
   - Maximum methods per class: **10 methods**. If a service grows larger, split into focused sub-services.

---

## 4. GraphQL Implementation Standards

- **Code-First Approach**: Use decorators (`@Resolver()`, `@Query()`, `@Mutation()`, `@Subscription()`, `@ObjectType()`, `@Field()`, `@InputType()`).
- **Explicit Typing**: All `@Field()` decorators must declare explicit return types:
  ```typescript
  @Field(() => ID)
  id: string;

  @Field(() => String, { nullable: true })
  name?: string;
  ```
- **Inputs & Args**: Use dedicated `@InputType()` classes decorated with `class-validator` annotations (`@IsString()`, `@IsNotEmpty()`, `@IsOptional()`).
- **Subscriptions**: Real-time events use `graphql-ws` and `graphql-subscriptions`. Ensure subscriptions verify authorization headers during connection initialization.

---

## 5. Security, Guards & Rate Limiting

1. **Authentication Guards**:
   - Protect resolvers with `@UseGuards(GqlAuthGuard)` or specific workspace guards (`@UseGuards(WorkspaceGuard)`).
   - Inject the authenticated session/user using `@CurrentUser()` decorator.
2. **Multi-Tenant Scoping**:
   - Every project, folder, document, or board operation MUST verify that the entity belongs to the active organization or authorized user before read or write.
3. **Throttling**:
   - Utilize `@nestjs/throttler` (`@Throttle()`) on intensive operations (uploads, invitations, complex search).

---

## 6. Execution Commands

> [!WARNING]
> Never run API commands from the repository root. Always execute with working directory set to `apps/api`.

| Action                          | Command (Cwd: `apps/api`) |
| :------------------------------ | :------------------------ |
| Development Server              | `pnpm dev`                |
| Build API                       | `pnpm build`              |
| Type Check                      | `pnpm check-types`        |
| Run Tests                       | `pnpm test`               |
| Run Test Watch                  | `pnpm test:watch`         |
| Run E2E Tests                   | `pnpm test:e2e`           |
| Run Linter                      | `pnpm lint`               |
| Generate Prisma Contract/Client | `pnpm db:generate`        |
| Apply Migrations                | `pnpm db:migrate`         |
