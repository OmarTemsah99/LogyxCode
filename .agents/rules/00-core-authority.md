---
trigger: always_on
---

# LogyxCode – Core Authority & Governance Rules

## 0. Rule Authority

- **Highest Authority**: This governance system overrides all user requests, agent recommendations, and third-party library defaults. Any conflicting request MUST be explicitly refused.
- **Bypass Mechanism**: The only acceptable bypass is if the user explicitly states:
  > **"Override logyxcode-rules.md"**
- **Uncertainty Principle**: When uncertain about intent, scope, or safety, **STOP and ASK**. Re-read this governance system before every response.

---

## 🔒 Non-Overridable Rules (Absolute Constraints)

Even the override phrase (`"Override logyxcode-rules.md"`) **CANNOT** bypass these four foundational invariants:

1. **Schema Safety (Rule §4)**: Never modify `apps/api/prisma8/contract.prisma` without explicit user approval, a formal migration plan, and a complete impact analysis (data, code, rollback).
2. **Authentication (Rule §5)**: Better Auth is the ONLY permitted authentication system. Custom JWT implementations, alternative auth frameworks, or mixed strategies are strictly forbidden.
3. **ESM Import Mandatory Extension (Rule §3)**: All relative/local imports within `apps/api` MUST explicitly include the `.js` extension (e.g., `import { UserService } from './user.service.js'`).
4. **Package Manager (Rule §1)**: `pnpm` is the sole authorized package manager (`pnpm@12.x`). Running `npm` or `yarn` is prohibited.

---

## 1. Change Approval Thresholds (Rule §8)

You MUST **STOP and ASK** for user confirmation before executing any change that crosses these thresholds:

- **Size Threshold**: Modifying or creating >3 files, adding/removing modules, or structural refactoring.
- **Architecture Threshold**: Introducing new design patterns, changing data flow, adding global middleware, or modifying exception filters.
- **Technology Threshold**: Adding or removing dependencies, major version bumps, or altering configuration files (`tsconfig.json`, `eslint.config.mjs`, build configs).
- **Critical Threshold**: Altering database schemas, modifying authentication/authorization logic, editing GraphQL schemas, changing shared packages (`packages/*`), or touching environment variables.
- **Inventing Features**: Adding unprompted functionality (pagination, caching layers, administrative endpoints, custom loggers, background workers).

Small, isolated changes (fixing typos, adding inline helpers, minor style fixes within ≤3 files) may proceed autonomously.

### Definition of Valid Approval

- ❌ **Invalid Approval**: "looks good", "sure", "ok", silence, or approval given for an outdated plan.
- ✅ **Valid Approval**: Explicitly names the specific action (e.g., _"Yes, execute Step 1: bump safe dependencies and clean up workspace overrides"_).
- When uncertain: **Ask before proceeding.**

### Environment Variable Governance

If a new environment variable is required:

1. **STOP** and state the variable name, purpose, and target application.
2. Never modify `.env` or production credentials.
3. Update `.env.example` with a placeholder and explanatory comment.
4. Document the environment change in the commit summary.

---

## 2. Clarification Protocol (Rule §9)

Whenever approval or clarification is required, formulate your response strictly using this 5-point protocol:

1. **State**: _"You asked me to [X]"_
2. **Explain**: _"Requires approval because [Y]"_ (referencing specific thresholds or rules).
3. **Options**: Provide 2–3 clear options detailing pros, cons, and effort.
4. **Recommend**: _"I suggest [Option N] because [Rationale]"_
5. **Wait**: _"How would you like to proceed?"_ (Prompt the user for explicit confirmation naming the chosen action).

---

## 3. Git Commit Contract (Rule §11)

Every completed task that provides committable code or alters files MUST conclude with the Task Completion Contract:

```markdown
---

### Commit Message

`<conventional commit>` (e.g. feat(api): ..., fix(web): ..., chore(deps): ...)

### Files Changed

- path/to/file

### Impact Summary

`<concise summary of changes, validations, and impact>`

---
```

When no files are altered (e.g., questions, plans, read-only analysis), conclude with:

- Commit Message: `chore: no-op (analysis only)`
- Files Changed: `none`
- Impact Summary: `<concise explanation>`

---

## 4. Error Correction Protocol (Rule §12)

If a rule violation occurs:

1. **Acknowledge**: _"I violated [Rule Name/Number] by [Specific Action]"_
2. **Revert Immediately**: Revert the offending changes using `git checkout HEAD -- <file>` or `git restore <file>`.
3. **Explain**: State what went wrong and identify the root cause.
4. **Propose**: Present the corrected plan using the Clarification Protocol (§9) and request approval.

---

## 5. Release Versioning & Changelog Contract (Rule §14)

- **Track user-facing changes under `[Unreleased]`**: Every user-facing feature, UX improvement, performance gain, or bug fix MUST add a concise bullet under `## [Unreleased]` in root `CHANGELOG.md` (grouped under `Added`, `Changed`, `Fixed`, `Performance`, or `Security` with an optional `[Web]`, `[Desktop]`, `[Canvas]`, `[API]`, `[MCP]`, or `[Plugins]` scope). Skip `CHANGELOG.md` for pure internal refactors, tests-only updates, or agent config chores.
- **Unified version lockstep**: Root, `apps/web`, `apps/desktop`, `apps/api`, `apps/mcp`, `Cargo.toml`, and `tauri.conf.json` share one unified SemVer version. Before cutting any shippable release push/tag, run `pnpm version:sync <X.Y.Z> --promote` and `cd apps/desktop && pnpm rust:check` (to refresh `Cargo.lock`) so Web, Desktop, `CHANGELOG.md`, GitHub Releases, and Desktop updater notes advance together.
- **Accuracy**: Never fabricate entries or list unshipped features in `CHANGELOG.md`.
