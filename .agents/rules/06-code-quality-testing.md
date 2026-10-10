---
trigger: always_on
---

# LogyxCode – Code Quality, Conventions & Testing Rules

## 1. Engineering Philosophy

> **Prefer boring over clever.**
>
> - `filter().map()` ✅ — Recursive reduce, chained ternaries, bitwise operations ❌
> - Clear and explicit code > magical one-liners.
> - Single Responsibility Principle: each module, service, and component should have one well-defined purpose.

---

## 2. Hard Code Limits (Refactoring Triggers)

Whenever a file or function exceeds these limits, **STOP and refactor**:

| Metric                    | Hard Limit     | Action if Exceeded                                         |
| :------------------------ | :------------- | :--------------------------------------------------------- |
| **File Length**           | **300 lines**  | Extract sub-components, services, or helper modules.       |
| **Function Length**       | **50 lines**   | Split into smaller, pure, single-purpose helper functions. |
| **Cyclomatic Complexity** | **10**         | Simplify branching, replace nested ifs with early returns. |
| **Nesting Depth**         | **3 levels**   | Invert conditions, guard clauses, extract inner blocks.    |
| **Class Methods**         | **10 methods** | Separate into focused sub-services or repositories.        |

---

## 3. TypeScript Strictness & Type Safety

- **Strict Mode**: TypeScript strict mode is enabled across the monorepo (`@repo/typescript-config`). TypeScript is strictly unified to **5.9.3** across all workspace projects.
- **No Unjustified `any`**:
  - The use of `any` is strictly prohibited.
  - If a 3rd-party library genuinely requires `any` or lacks types, provide explicit inline documentation explaining why, or cast using `unknown` with a type guard.
- **Explicit Public Types**: All public service methods, exported functions, and GraphQL resolvers must declare explicit return types.

---

## 4. Testing Standards (Rule §6)

- **Mandatory Test Coverage**:
  - Every service method containing business logic, validation, authorization, or calculations must have unit tests.
  - Maintain **70%+ coverage** across all business logic.
- **Testing Tools**:
  - **API**: Jest + Supertest (`@nestjs/testing`).
  - **Web**: Jest + React Testing Library.
- **File Co-location**:
  - Tests must be co-located with the source file:
    - `*.service.spec.ts` alongside `*.service.ts`
    - `*.resolver.spec.ts` alongside `*.resolver.ts`
    - `*.test.tsx` alongside `*.tsx`
- **Descriptive Naming**:
  - ✅ `'should throw ConflictException if workspace slug already exists'`
  - ❌ `'works'`, `'test 1'`

---

## 5. Prohibited Actions (Rule §13)

- **🚨 Critical Violations**:
  - Modifying the database schema without prior approval and a migration plan.
  - Introducing alternative authentication frameworks or modifying auth logic silently.
  - Adding new dependencies without explicit approval.
  - Restructuring directories or moving files outside task scope.
  - Modifying environment variables or `.env` files without following the protocol.
- **⚠️ Discouraged Practices**:
  - Inventing unrequested features (e.g. unsolicited pagination, caching, logging frameworks).
  - Premature abstractions for fewer than two distinct, real-world use cases.
  - Verbose commentary explaining self-evident code.

---

## 6. Monorepo Quality Verification Workflow

Run verification commands from their respective workspaces:

```bash
# 1. API Verification
cd apps/api && pnpm check-types && pnpm lint && pnpm test

# 2. Web Verification
cd apps/web && pnpm check-types && pnpm lint && pnpm test

# 3. MCP Verification
cd apps/mcp && pnpm check-types && pnpm lint && pnpm build
```
