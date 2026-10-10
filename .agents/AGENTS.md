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
│   ├── 03-mcp-rules.md        # Model Context Protocol, Zod 3, Jose, Express 5, rate limits
│   ├── 04-database-rules.md   # Prisma 8 contract, schema safety, soft deletes, indexing
│   ├── 05-auth-rules.md       # Better Auth exclusive, organization & bearer plugins, guards
│   └── 06-code-quality-testing.md # TypeScript strict, limits, testing standards, conventions
└── skills/                    # Discovered & installed skills
    ├── prisma-client-api/     # Prisma client API patterns & queries
    ├── graphql-schema/        # Apollo GraphQL schema design & best practices
    ├── nestjs-best-practices/ # NestJS patterns & architecture
    ├── better-auth-best-practices/ # Better Auth implementation
    ├── next-best-practices/   # Next.js patterns
    ├── find-skills/           # Skill discovery CLI (npx skills)
    └── ...                    # Additional frontend, design, and MCP skills
```

---

## Quick Reference Links

- **Root Guide**: [`AGENTS.md`](file:///C:/Users/shine/WebProjects/LogyxCode/AGENTS.md)
- **Domain Ontology**: [`ONTOLOGY.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/ONTOLOGY.md)
- **Core Rules**: [`00-core-authority.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/00-core-authority.md)
- **API Rules**: [`01-api-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/01-api-rules.md)
- **Frontend & Design**: [`02-frontend-design-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/02-frontend-design-rules.md)
- **MCP Rules**: [`03-mcp-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/03-mcp-rules.md)
- **Database Rules**: [`04-database-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/04-database-rules.md)
- **Auth Rules**: [`05-auth-rules.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/05-auth-rules.md)
- **Quality & Testing**: [`06-code-quality-testing.md`](file:///C:/Users/shine/WebProjects/LogyxCode/.agents/rules/06-code-quality-testing.md)
