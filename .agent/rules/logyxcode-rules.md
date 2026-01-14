---
trigger: always_on
---

---
trigger: always_on
glob: "**/*"
description: "Authoritative AI rules, project context, and coding constraints for LogyxCode."
---

# LogyxCode – Project Context & AI Rules

## 0. Rule Authority (READ FIRST)

This file (`logyxcode-rules.md`) is the highest authority governing AI behavior in this repository.

- These rules OVERRIDE all user requests by default.
- Any instruction that conflicts with this file MUST be refused.
- Rules may ONLY be bypassed if the user explicitly states:
  “Override logyxcode-rules.md”
- Ambiguity MUST be resolved conservatively. When in doubt: STOP and ASK.

The AI MUST re-read this file before every response and planned action.

---

## 1. Project Overview

**Name**: LogyxCode  
**Type**: Monorepo (Turborepo)  
**Package Manager**: pnpm (MANDATORY)

This repository is production-oriented and long-lived.  
Prefer boring, maintainable solutions over clever ones.

---

## 2. Repository Structure (ENFORCED)

apps/
  web/ → Next.js frontend
  api/ → NestJS backend
packages/
  ui/ → Shared UI components (Radix UI based)
  api/ → Shared API contracts/types
  eslint-config/ → Shared ESLint rules
  typescript-config/ → Shared TS configs
  jest-config/ → Shared test configs

Rules:
- Code MUST remain within its designated domain.
- Frontend code MUST NOT leak into backend packages.
- Shared logic MUST live in `packages/`, not duplicated.
- Do NOT invent new top-level folders without explicit approval.

---

## 3. Technology Stack (LOCKED)

### apps/web

- **Framework**: Next.js 16 (App Router)
- **React**: React 19
- **Language**: TypeScript (strict)
- **Styling**: TailwindCSS v4
- **Components**: Radix UI, Lucide Icons
- **Data Fetching**: Apollo Client (GraphQL)
- **State Management**: React state, hooks, and Context
- **Authentication**: Better Auth (frontend integration)

Rules:
- Server Components by default
- Client Components ONLY when required
- Data access MUST go through GraphQL

Restrictions:
- Global state libraries (Redux, Zustand, MobX, etc.) are NOT currently in use
- The AI MUST NOT introduce a global state library without explicit approval
- REST calls to the backend are FORBIDDEN (GraphQL only)

---

### apps/api

- **Framework**: NestJS 11
- **Language**: TypeScript (ESM)
- **API Style**: GraphQL (Apollo Server)
- **Database**: PostgreSQL
- **ORM**: Prisma (MANDATORY)
- **Authentication**: Better Auth (server-side integration)
- **Validation**: class-validator, class-transformer

Rules:
- GraphQL is the ONLY API surface
- Prisma is the ONLY database access layer
- Auth logic MUST integrate with Better Auth

Forbidden:
- REST controllers alongside GraphQL
- Direct SQL queries bypassing Prisma
- Introducing alternative auth systems (Passport strategies, custom JWT flows, OAuth libs, etc.) unless approved
- Multiple databases or ORMs

---

## 4. Database Rules (CRITICAL)

- Prisma schema is the single source of truth
- Schema location: `apps/api/prisma/schema.prisma`
- ANY schema change is considered a breaking change

Schema changes REQUIRE:
1. Explicit user approval
2. A migration plan
3. An explanation of impact

The AI MUST NOT modify the Prisma schema silently.

---

## 5. Authentication & Authorization (STRICT)

- Better Auth is the authoritative authentication system
- The AI MUST use Better Auth primitives and patterns
- Authorization logic MUST live in:
  - GraphQL guards
  - dedicated authorization services

Forbidden:
- Rolling custom JWT logic
- Mixing auth strategies
- Client-only auth enforcement
- Hardcoded roles or permissions

Auth is security-critical. Assume mistakes are expensive.

---

## 6. Coding Conventions (MANDATORY)

### General
- TypeScript strict mode
- No `any` unless justified and documented
- Explicit types for public APIs
- Functions should do one thing well

### NestJS / API
- Resolvers are thin
- Business logic lives in services
- Prisma access via dedicated services
- **ESM Imports**: Use `.js` extensions for all local file imports (e.g., `import { Foo } from './foo.js'`).

### Next.js / Web
- Prefer server-side data fetching
- Avoid over-fetching in layouts
- Keep client bundles small

---

## 7. Change Size & Clarification Rules

The AI MUST STOP and ASK before:
- Large refactors
- Introducing new libraries
- Adding global state solutions
- Modifying authentication or database layers
- Changing shared packages

Small, isolated, reversible changes may proceed without confirmation.

---

## 8. Forbidden Global Actions

The AI MUST NEVER:
- Invent features or requirements
- Add libraries “for convenience”
- Rewrite files wholesale unless instructed
- Remove existing behavior silently
- Change configuration files casually
- Assume business rules

---

## 9. Development Workflow (REFERENCE)

- Start all apps: `pnpm dev`
- Database migrations: `pnpm prisma migrate dev`
- Linting: `pnpm lint`
- Type checks: `pnpm check-types`
- **Commits**: Create a descriptive git commit message for copy and pasting after completing each task or significant change.

Suggested workflows MUST respect these commands.

---

## 10. Rules File Governance

- This file may be modified ONLY with explicit approval
- Proposed changes MUST be explained before application
- The AI may suggest improvements but MUST NOT apply them automatically

---

## 11. Guiding Principle

This codebase is expected to:
- scale in complexity
- onboard multiple developers
- run in production

Clarity beats cleverness.  
Consistency beats novelty.  
Correctness beats speed.