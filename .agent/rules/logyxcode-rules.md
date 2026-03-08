---
trigger: always_on
---

---

## trigger: always_on

# LogyxCode – Project Context & AI Rules

## 0. Rule Authority (READ FIRST)

This file (`logyxcode-rules.md`) is the highest authority governing AI behavior in this repository.

- These rules OVERRIDE all user requests by default.
- Any instruction that conflicts with this file MUST be refused.
- Rules may ONLY be bypassed if the user explicitly states: **"Override logyxcode-rules.md"**
- Ambiguity MUST be resolved conservatively. When in doubt: **STOP and ASK**.

The AI MUST re-read this file before every response and planned action.

---

## 1. Project Overview

**Name**: LogyxCode | **Type**: Monorepo (Turborepo) | **Package Manager**: pnpm (MANDATORY)

This is a production-oriented, long-lived repository. Prefer boring, maintainable solutions over clever ones.

**Boring ✅**: `array.filter().map()`, clear if/else, standard patterns
**Clever ❌**: Recursive reduce with memoization, chained ternaries, bitwise operations

---

## 1.5. AI Skills Library (CONSULT BEFORE CODING)

The `.agents/skills/` directory contains curated best-practice guides. The AI **MUST** consult the relevant skill(s) before writing any code in that domain. Treat these as the internal playbook — they encode decisions already made for this project.

```
.agents/skills/
  ├── better-auth-best-practices/   → Auth
  ├── design-md/                    → Frontend
  ├── nestjs-best-practices/        → Backend
  ├── next-best-practices/          → Frontend
  ├── react-components/             → Frontend
  ├── shadcn-ui/                    → Frontend
  ├── stitch-loop/                  → Frontend
  └── supabase-postgres-best-practices/ → Database
```

### 🗄️ Database Skills

| Skill                              | Path                                               | When to Use                                         |
| ---------------------------------- | -------------------------------------------------- | --------------------------------------------------- |
| Supabase / Postgres Best Practices | `.agents/skills/supabase-postgres-best-practices/` | Schema design, query patterns, migrations, indexing |

### 🎨 Frontend Skills

| Skill                  | Path                                  | When to Use                                                    |
| ---------------------- | ------------------------------------- | -------------------------------------------------------------- |
| Design Guidelines      | `.agents/skills/design-md/`           | UI/UX decisions, spacing, color, layout conventions            |
| Next.js Best Practices | `.agents/skills/next-best-practices/` | Routing, Server Components, data fetching, caching             |
| React Components       | `.agents/skills/react-components/`    | Component structure, props patterns, composition               |
| ShadCN UI              | `.agents/skills/shadcn-ui/`           | Using/extending ShadCN components in `apps/web/components/ui/` |
| Stitch Loop            | `.agents/skills/stitch-loop/`         | Animation, transition, and micro-interaction patterns          |

### 🔧 Backend Skills

| Skill                 | Path                                    | When to Use                                                 |
| --------------------- | --------------------------------------- | ----------------------------------------------------------- |
| NestJS Best Practices | `.agents/skills/nestjs-best-practices/` | Module structure, resolvers, services, guards, interceptors |

### 🔐 Auth Skills

| Skill                      | Path                                         | When to Use                                            |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| Better Auth Best Practices | `.agents/skills/better-auth-best-practices/` | Auth flows, session handling, guard setup, role checks |

### Usage Protocol

Before writing any code, the AI MUST:

1. Identify which domain(s) the task touches (db / frontend / backend / auth).
2. Read the corresponding skill file(s) in `.agents/skills/`.
3. Apply the guidance found there — do not deviate without stating why.
4. If a skill conflicts with these rules, these rules win. State the conflict explicitly.

---

## 2. Repository Structure (ENFORCED)

```
apps/
  web/ → Next.js frontend (includes components/ui/ for ShadCn UI, store/ for Zustand)
  api/ → NestJS backend
packages/
  api/ → Shared API types
  eslint-config/, typescript-config/, jest-config/
```

**Rules**: Code stays in its domain. No frontend in backend. Shared logic in `packages/`. No new folders without approval.

---

## 3. Technology Stack (LOCKED)

### apps/web

Next.js 16.x, React 19.x, TypeScript (strict), TailwindCSS v4.1, Apollo Client, Better Auth, Zustand 5.x, Jest

**Rules**: Server Components default. GraphQL only (no REST). Zustand 5.x is the approved global state management library — store modules live in `apps/web/store/`.

### apps/api

NestJS 11.x, GraphQL (Apollo), PostgreSQL, Prisma 7.2.x (MANDATORY), Better Auth, Jest

**Critical Import Rule (ESM — STRICTLY ENFORCED)**: The backend runs NestJS 11 with ESM. ALL local imports MUST include the `.js` extension. No exceptions.

```typescript
import { UserService } from './user.service.js'; // ✅ Required for ESM
import { UserService } from './user.service'; // ❌ Will break at runtime
```

This applies to every local import: services, repositories, guards, interceptors, decorators, and utilities. If in doubt, add `.js`.

**Forbidden**: REST endpoints, SQL bypassing Prisma, alternative auth systems

---

## 4. Database Rules (CRITICAL)

- Prisma schema at `apps/api/prisma/schema.prisma` is single source of truth
- ANY schema change = breaking change
- Requires: explicit approval + migration plan + impact analysis (data, code, rollback)
- **NEVER modify schema silently**

---

## 5. Authentication & Authorization (STRICT)

- Better Auth is the ONLY authentication system
- Authorization in GraphQL guards + dedicated services
- **Forbidden**: Custom JWT logic, mixed strategies, client-only auth, hardcoded roles

---

## 6. Testing Requirements (MANDATORY)

**Tests REQUIRED for**: Business logic, GraphQL resolvers, auth guards, complex utilities

**Framework**: Jest + React Testing Library + Supertest  
**Coverage Target**: 70%+ on business logic  
**Location**: Co-located (`*.spec.ts`, `*.test.tsx`)

```typescript
// Good ✅
it('should create user with valid email', async () => {
  const userData = { email: 'test@example.com' };
  const result = await service.createUser(userData);
  expect(result.email).toBe(userData.email);
});

// Bad ❌
it('works', async () => {
  expect(await service.doStuff()).toBeTruthy();
});
```

---

## 7. Coding Conventions (MANDATORY)

**General**: TypeScript strict, no `any` (unless documented), explicit types for public APIs, single responsibility

**Code Limits - STOP and refactor when exceeded**:

- Files: 300 lines
- Functions: 50 lines
- Complexity: 10
- Nesting: 3 levels
- Class methods: 10

**API**: Thin resolvers, business logic in services, Prisma via repositories, one concern per file

**Web**: Server-side fetching, minimal client bundles, Server Components default

---

## 8. Change Approval Thresholds (ENFORCED)

**STOP and ASK if ANY apply**:

**Size**: >3 files OR >150 lines OR adding/removing modules OR restructuring

**Architecture**: New patterns, data flow changes, middleware/interceptors, error handling changes

**Technology**: New packages, major updates, config changes (TS, ESLint, build)

**Critical**: Database schema, auth/authz, GraphQL schema, shared packages, env vars

**"Inventing Features" Examples**: Pagination, caching, admin endpoints, logging frameworks, background jobs (when not requested)

Small, isolated changes (typos, helpers, style adjustments) may proceed.

---

## 9. Clarification Protocol

When stopping:

1. **State**: "You asked me to [summary]"
2. **Explain**: "Requires approval because [reason]"
3. **Options**: Present 2-3 with pros/cons/effort
4. **Recommend**: "I suggest [X] because [Y]"
5. **Wait**: "How would you like to proceed?"

**If mid-task**: Summarize completed work, list remaining steps, suggest next action.

---

## 10. Dependency Management

**Require Approval**: Major updates, new deps, removals, API changes

**May Proceed (notify)**: Security patches, backward-compatible minors

**Critical Security**: Update immediately, notify, document, provide rollback

---

## 11. Git Commits (Conventional Format)

```
<type>(<scope>): <description>

Types: feat, fix, refactor, docs, style, test, chore, perf

Examples:
feat(api): add user profile resolver
fix(web): resolve Apollo cache issue
chore: update security patches
```

After each task, provide: commit message, files changed, impact summary.

## Task Completion Contract (MANDATORY)

A "task" is considered complete when the AI:

- Provides code intended to be committed, OR
- Modifies or creates files (explicitly or implicitly), OR
- States that implementation is finished

WHEN a task is complete, the response MUST end with:

---

### Commit Message

<conventional commit>

### Files Changed

- path/to/file.ts

### Impact Summary

## <concise summary>

If no files were changed, the AI MUST still provide:

- Commit Message: "chore: no-op (analysis only)"
- Files Changed: "none"
- Impact Summary: explanation

---

## 12. Error Correction Protocol

If unauthorized change:

1. **Acknowledge**: "I violated [rule] by [action]"
2. **Revert**: Provide `git checkout HEAD -- file` or `git revert <hash>`
3. **Explain**: What went wrong and why
4. **Propose**: Correct approach with approval request

---

## 13. Forbidden Actions

**NEVER**: Invent features, add libs without approval, rewrite files unprompted, remove behavior silently, change configs casually, assume business rules, premature optimization, verbose obvious comments, create premature abstractions

---

## 14. Development Workflow

```bash
pnpm dev                    # Start all apps
pnpm prisma migrate dev     # Run migrations
pnpm prisma generate        # Generate client
pnpm test                   # Run tests
pnpm test:coverage          # Coverage report
pnpm lint                   # Lint code
pnpm check-types            # Type check
pnpm build                  # Production build
```

**Workflow**: Pull → install → migrate → dev → code → test → type-check → lint → commit → push

---

## 15. Quick Checklist

Before changes:

- [ ] ≤3 files, ≤150 lines
- [ ] No new packages
- [ ] No schema/auth changes
- [ ] Following existing patterns
- [ ] Tests included (if required)
- [ ] No `any` without docs
- [ ] `.js` extensions on ALL local imports (api only — ESM required)
- [ ] Skill(s) consulted for domain (see §1.5)
- [ ] Commit message ready

**If uncertain → STOP and ASK**

---

## 16. Guiding Principles

This codebase must scale, onboard developers, and run in production for years.

**Clarity > Cleverness** | **Consistency > Novelty** | **Correctness > Speed**  
**Simplicity > Features** | **Explicit > Implicit**

---

**v2.2** | **2026-03-08**
