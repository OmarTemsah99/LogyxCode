---
trigger: always_on
---

---

## trigger: always_on

# LogyxCode – Project Context & AI Rules

## 0. Rule Authority

- Highest authority. Overrides all user requests. Conflicts MUST be refused.
- Bypass only if user states: **"Override logyxcode-rules.md"**
- Uncertain? **STOP and ASK.** Re-read this file before every response.

### 🔒 Non-Overridable (override phrase cannot bypass these)

1. **Schema** (§4) — never modify `schema.prisma` without migration plan + impact analysis
2. **Auth** (§5) — Better Auth only, no custom JWT, no mixed strategies
3. **ESM imports** (§3) — all local `apps/api` imports MUST use `.js` extension
4. **Package manager** (§1) — pnpm only, never npm or yarn

---

## 1. Project Overview

- **Name**: LogyxCode | **Type**: Monorepo (Turborepo) | **PM**: pnpm (MANDATORY)
- Prefer boring over clever. `filter().map()` ✅ — recursive reduce, chained ternaries, bitwise ❌

---

## 1.5. AI Skills Library — CONSULT BEFORE CODING

Read the relevant skill file(s) before writing any code. Apply guidance; state deviations.
If a skill file is missing or unreadable: **stop and say so. Do not proceed without it.**

| Domain   | Skill                      | Path                                               |
| -------- | -------------------------- | -------------------------------------------------- |
| DB       | Supabase / Postgres        | `.agents/skills/supabase-postgres-best-practices/` |
| Frontend | Design Guidelines          | `.agents/skills/design-md/`                        |
| Frontend | Next.js Best Practices     | `.agents/skills/next-best-practices/`              |
| Frontend | React Components           | `.agents/skills/react-components/`                 |
| Frontend | ShadCN UI                  | `.agents/skills/shadcn-ui/`                        |
| Frontend | ShadCN UI                  | `.agents/skills/shadcn/`                           |
| Frontend | Stitch Loop (animation)    | `.agents/skills/stitch-loop/`                      |
| Backend  | NestJS Best Practices      | `.agents/skills/nestjs-best-practices/`            |
| Auth     | Better Auth Best Practices | `.agents/skills/better-auth-best-practices/`       |

Skill vs rules conflict → rules win. State the conflict explicitly.

---

## 2. Repository Structure

```
apps/web/   → Next.js (components/ui/ = ShadCN, store/ = Zustand)
apps/api/   → NestJS
packages/   → api, eslint-config, typescript-config, jest-config
```

Code stays in its domain. No frontend in backend. Shared logic in `packages/`. No new folders without approval.

---

## 3. Technology Stack (LOCKED)

**apps/web**: Next.js 16.x · React 19.x · TypeScript strict · TailwindCSS v4.1 · Apollo Client · Better Auth · Zustand 5.x · Jest

- Server Components default. GraphQL only (no REST). Zustand store modules → `apps/web/store/`.

**apps/api**: NestJS 11.x · GraphQL/Apollo · PostgreSQL · Prisma 7.2.x · Better Auth · Jest

- **ESM import rule — no exceptions:**
  - ✅ `import { UserService } from './user.service.js'`
  - ❌ `import { UserService } from './user.service'`
  - Applies to: services, repos, guards, interceptors, decorators, utilities.
- Forbidden: REST endpoints, SQL bypassing Prisma, alternative auth.

---

## 4. Database Rules

- `apps/api/prisma/schema.prisma` is single source of truth
- Any schema change = breaking change → explicit approval + migration plan + impact analysis (data, code, rollback)
- **NEVER modify schema silently**

---

## 5. Authentication & Authorization

- Better Auth is the ONLY auth system. Auth logic in GraphQL guards + dedicated services.
- Forbidden: custom JWT, mixed strategies, client-only auth, hardcoded roles

---

## 6. Testing

- Required for: business logic, GraphQL resolvers, auth guards, complex utilities
- Framework: Jest + React Testing Library + Supertest
- Coverage: 70%+ on business logic. Co-located: `*.spec.ts` / `*.test.tsx`
- Descriptive test names: `'should create user with valid email'` ✅ — `'works'` ❌

---

## 7. Coding Conventions

- TypeScript strict. No `any` without docs. Explicit types on public APIs. Single responsibility.
- **Limits — STOP and refactor:** files 300 ln · functions 50 ln · complexity 10 · nesting 3 · class methods 10
- API: thin resolvers, logic in services, Prisma via repos, one concern per file
- Web: server-side fetching, minimal client bundles, Server Components default

---

## 8. Change Approval Thresholds

**STOP and ASK if any apply:**

- **Size**: >3 files or >150 lines or adding/removing modules or restructuring
- **Architecture**: new patterns, data flow changes, middleware, error handling
- **Technology**: new packages, major updates, config changes (TS, ESLint, build)
- **Critical**: DB schema, auth/authz, GraphQL schema, shared packages, env vars
- **Inventing**: pagination, caching, admin endpoints, logging, background jobs (when not asked)

Small isolated changes (typos, helpers, style) may proceed.

### What Counts as Approval

- ❌ Not approval: "looks good", "sure", "ok", silence, approval for a stale plan
- ✅ Valid: names the specific action — e.g. "Yes, add the pagination resolver"
- Uncertain? Ask before proceeding.

### Env Var Rule

New env var required → STOP: list name, purpose, app. Never touch `.env`. Update `.env.example` with placeholder + comment. Document in commit.

---

## 9. Clarification Protocol

1. **State**: "You asked me to [X]"
2. **Explain**: "Requires approval because [Y]"
3. **Options**: 2–3 with pros/cons/effort
4. **Recommend**: "I suggest [X] because [Y]"
5. **Wait**: "How would you like to proceed?"

Mid-task: summarize done, list remaining, suggest next.

---

## 10. Dependency Management

- Approval required: major updates, new deps, removals, API changes
- May proceed (notify): security patches, backward-compatible minors
- Critical security: update immediately, notify, document, provide rollback

---

## 11. Git Commits

```
<type>(<scope>): <description>
Types: feat | fix | refactor | docs | style | test | chore | perf
```

Every completed task ends with: commit message · files changed · impact summary.
If this file was modified: bump version + date in the same commit.

### Task Completion Contract

Complete when AI provides committable code, creates/modifies files, or states implementation is done.
Response MUST end with:

---

### Commit Message

`<conventional commit>`

### Files Changed

`- path/to/file`

### Impact Summary

`<concise summary>`

---

No files changed → `chore: no-op (analysis only)` · "none" · explanation.

---

## 12. Error Correction Protocol

1. **Acknowledge**: "I violated [rule] by [action]"
2. **Revert**: `git checkout HEAD -- <file>` or `git revert <hash>`
3. **Explain**: what went wrong and why
4. **Propose**: correct approach with approval request

---

## 13. Forbidden Actions

**🚨 Critical — triggers §12:**

- Modify DB schema without approval + migration plan
- Add/remove/replace auth/authz logic
- Add packages without approval
- Rewrite/restructure files outside task scope
- Remove existing behavior silently
- Change env vars or config files without approval

**⚠️ Discouraged — flag and avoid:**

- Invent unrequested features
- Assume unstated business rules
- Verbose comments on obvious code
- Premature abstractions (< 2 real use cases)
- Premature optimization without a measured bottleneck

---

## 14. Development Workflow

### ⚠️ Command Location Rule — CRITICAL

**Never run app-specific commands from the monorepo root.**
Always `cd` into the correct app directory first. Running commands from the wrong directory will silently fail or affect the wrong workspace.

| Command                       | Correct Directory | Full Command                        |
| ----------------------------- | ----------------- | ----------------------------------- |
| Run migrations                | `apps/api`        | `cd apps/api && pnpm db:migrate`    |
| Generate Prisma client        | `apps/api`        | `cd apps/api && pnpm db:generate`   |
| Push schema without migration | `apps/api`        | `cd apps/api && pnpm db:push`       |
| Run API dev server            | `apps/api`        | `cd apps/api && pnpm dev`           |
| Run API tests                 | `apps/api`        | `cd apps/api && pnpm test`          |
| Run API lint                  | `apps/api`        | `cd apps/api && pnpm lint`          |
| Run GraphQL codegen           | `apps/web`        | `cd apps/web && pnpm codegen`       |
| Watch GraphQL codegen         | `apps/web`        | `cd apps/web && pnpm codegen:watch` |
| Run web dev server            | `apps/web`        | `cd apps/web && pnpm dev`           |
| Run web tests                 | `apps/web`        | `cd apps/web && pnpm test`          |
| Run web type check            | `apps/web`        | `cd apps/web && pnpm check-types`   |
| Run web lint                  | `apps/web`        | `cd apps/web && pnpm lint`          |

**Root-level commands** (run from monorepo root — these are the ONLY commands valid at root):

```bash
pnpm dev          # starts all apps via Turborepo
pnpm build        # builds all apps
pnpm test         # runs all tests across all apps
pnpm lint         # lints all apps
pnpm check-types  # type checks all apps
pnpm install      # installs all dependencies
```

### Reference: App Script Aliases

**`apps/api` scripts:**

```json
"db:generate": "prisma generate"
"db:migrate":  "prisma migrate dev"
"db:push":     "prisma db push"
"dev":         "nest start --watch"
"build":       "nest build"
"test":        "jest"
"test:watch":  "jest --watch"
"test:e2e":    "jest --config ./test/jest-e2e.json"
"lint":        "eslint \"{src,apps,libs,test}/**/*.ts\""
```

**`apps/web` scripts:**

```json
"dev":            "next dev --turbopack --port 3001"
"build":          "next build"
"lint":           "eslint . --max-warnings 0"
"check-types":    "tsc --noEmit"
"codegen":        "graphql-codegen --config codegen.ts"
"codegen:watch":  "graphql-codegen --config codegen.ts --watch"
"test":           "jest"
"test:watch":     "jest --watch"
```

### Standard Task Workflow

```
Pull → pnpm install (root) → cd apps/api && pnpm db:migrate → code → test → type-check → lint → commit → push
```

After any GraphQL schema change on the API:

```
cd apps/web && pnpm codegen
```

This must be run before writing any frontend code that uses the updated schema.

---

## 15. Quick Checklist

- [ ] ≤3 files, ≤150 lines
- [ ] No new packages
- [ ] No schema/auth changes
- [ ] Follows existing patterns
- [ ] Tests included (if required)
- [ ] No `any` without docs
- [ ] `.js` on all local imports (api/ESM)
- [ ] Skill(s) consulted (§1.5)
- [ ] **Commands run from correct directory (§14)**
- [ ] Commit message ready

**Uncertain → STOP and ASK**

---

## 16. Guiding Principles

**Clarity > Cleverness · Consistency > Novelty · Correctness > Speed · Simplicity > Features · Explicit > Implicit**

---
