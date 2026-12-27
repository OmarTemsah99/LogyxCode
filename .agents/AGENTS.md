# LogyxCode – Agents Directory Index & Guide

This directory (`.agents/`) contains the complete system prompt context, domain rules, application ontology, and AI skills for the LogyxCode monorepo.

---

## Directory Structure

```
.agents/
├── AGENTS.md                  # This guide
├── ONTOLOGY.md                # Comprehensive application domain ontology
├── rules/                     # Modular, domain-specific rule files
│   ├── 00-core-authority.md   # Non-overridables, change thresholds, clarification protocol, git contracts
│   ├── 01-api-rules.md        # NestJS 12, GraphQL, ESM .js imports, architecture
│   ├── 02-frontend-design-rules.md # Next.js 16, React 19, Tailwind v4, ShadCN, Zustand, Apollo Client
│   ├── 03-mcp-rules.md        # Model Context Protocol, Zod 4, Jose, Express 5, rate limits
│   ├── 04-database-rules.md   # Prisma 8 contract, schema safety, soft deletes, indexing
│   ├── 05-auth-rules.md       # Better Auth exclusive, roles (incl. viewer), generateWsToken, keychain tokens
│   ├── 06-code-quality-testing.md # TypeScript 5.9.3 strict, limits, testing standards, multi-package checks
│   └── 07-desktop-rust-tauri-rules.md # Tauri v2 12-module Rust host, async IPC, logyx-blob://, CSP, CI invariants
├── plans/                     # Living feature plans (status + progress log)
│   ├── thoughts-board-canvas-engine.md # Custom Excalidraw-style canvas engine for Thoughts Board
│   ├── market-gtm-strategy.md # Market research, pricing tiers, operational cost & GTM strategy
│   └── hexagonal-local-first-architecture.md # Hexagonal core kernel, dynamic plugins, SQLite & desktop roadmap
└── skills/                    # Discovered & installed skills
    ├── prisma-client-api/     # Prisma client API patterns & queries
    ├── graphql-schema/        # Apollo GraphQL schema design & best practices
    ├── nestjs-best-practices/ # NestJS patterns & architecture
    ├── better-auth-best-practices/ # Better Auth implementation
    ├── next-best-practices/   # Next.js patterns
    ├── find-skills/           # Skill discovery CLI (npx skills)
    ├── customer-research/     # Customer & market research, JTBD, PMF & VOC synthesis
    ├── competitor-profiling/  # Competitive intelligence & comparison matrices
    ├── pricing/               # SaaS pricing models, value metrics & tier packaging
    ├── paywalls/              # In-app upgrade screens, feature gates & freemium conversion
    ├── launch/                # SLC readiness gate, ORB channels & 5-phase launch strategy
    ├── revops/                # PLG/PQL scoring, pipeline metrics & unit economics
    ├── video/                 # Programmatic & AI product demo video workflows
    ├── impeccable/            # Structured UX critique, visual hierarchy & surface polish (bundled agents & references)
    ├── make-interfaces-feel-better/ # Interaction feel, control grouping, menus & tooltip craft
    ├── apple-design/          # Fluid native desktop interaction patterns (+ break-ui stress testing)
    ├── accessibility/         # WCAG 2.2 AA checklists for keyboard, focus rings, ARIA & contrast
    ├── baseline-ui/           # Tailwind + Radix/ShadCN spacing, typography & button hierarchy constraints
    ├── rust-best-practices/   # Idiomatic Rust, borrowing, clippy, error handling & performance guide
    ├── rust-testing/          # Rust unit, integration, async, property-based & coverage testing guide
    ├── tauri-v2/              # Tauri v2 config, IPC commands, capabilities, plugins, updater & builds
    └── ...                    # Additional frontend, design, copywriting, and MCP skills (plus Google modern-web-guidance plugin)
```

---

## Quick Reference Links

- **Root Guide**: [`AGENTS.md`](../AGENTS.md)
- **Domain Ontology**: [`ONTOLOGY.md`](ONTOLOGY.md)
- **Core Rules**: [`00-core-authority.md`](rules/00-core-authority.md)
- **API Rules**: [`01-api-rules.md`](rules/01-api-rules.md)
- **Frontend & Design**: [`02-frontend-design-rules.md`](rules/02-frontend-design-rules.md)
- **MCP Rules**: [`03-mcp-rules.md`](rules/03-mcp-rules.md)
- **Database Rules**: [`04-database-rules.md`](rules/04-database-rules.md)
- **Auth Rules**: [`05-auth-rules.md`](rules/05-auth-rules.md)
- **Quality & Testing**: [`06-code-quality-testing.md`](rules/06-code-quality-testing.md)
- **Desktop, Rust & Tauri Rules**: [`07-desktop-rust-tauri-rules.md`](rules/07-desktop-rust-tauri-rules.md)
- **Plan – Thoughts Board Canvas Engine**: [`thoughts-board-canvas-engine.md`](plans/thoughts-board-canvas-engine.md)
- **Plan – Market Research, Pricing & GTM Strategy**: [`market-gtm-strategy.md`](plans/market-gtm-strategy.md)
- **Plan – Hexagonal Local-First Architecture**: [`hexagonal-local-first-architecture.md`](plans/hexagonal-local-first-architecture.md)
