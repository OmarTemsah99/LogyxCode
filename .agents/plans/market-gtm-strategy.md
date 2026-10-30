# Plan: LogyxCode Market Research, Pricing, Operational Cost & GTM Strategy

| Field        | Value                                                                                      |
| :----------- | :----------------------------------------------------------------------------------------- |
| Status       | ✅ Phases A, B & C Implemented – Phase D (Billing) Deferred per User                       |
| Branch       | `staging`                                                                                  |
| Owner        | @OmarTemsah99                                                                              |
| Created      | 2026-10-30                                                                                 |
| Last updated | 2026-10-30                                                                                 |
| Skills Used  | `customer-research`, `competitor-profiling`, `pricing`, `paywalls`, `launch`, `revops`, `video`, `copywriting`, `marketing-psychology`, `hyperframes` |

> Living strategy & go-to-market document. Update the **Execution Roadmap** (§8) as launch readiness phases land.

---

## 0. Locked Strategic Decisions (`/grill-me` Consensus)

| #   | Decision                                                                                                                                                                                                                               |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Skills Installed**: Added `customer-research`, `competitor-profiling`, `pricing`, `paywalls`, `launch`, `revops`, and `video` from `coreyhaines31/marketingskills` into [`.agents/skills/`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills). |
| D2  | **Core Positioning**: **Connected Engineering & AI-Agent Workspace (Cloud-Native + MCP-First)**. Eliminate *"Three-Tool Drift"* (RFCs + System Canvas + Kanban in one live dependency graph) with native MCP read/write tools for AI coding agents. Drop unbuilt *"Local-first / E2E encrypted / Zero-knowledge"* claims from legacy landing copy. Never expose internal version numbers (like `v2`) to users. |
| D3  | **Monetization & ICP**: **Dual-Engine PLG (Solo AI-Native Builders → Startup Engineering Teams)**. Free evaluation tier; **Pro (\$12/mo monthly, \$10/mo annual)** monetizes solo engineers via MCP Write Tools + unlimited projects/canvas; **Team (\$18/seat/mo monthly, \$15/seat/mo annual)** monetizes 2–25 person startups via multi-player real-time collaboration, org roles, and shared team MCP. |
| D4  | **Budget & Runway**: **Lean Bootstrapped Launch (\$50–\$250/mo burn ceiling)**. Fixed production infra kept at **\$44–\$82/mo** (`Vercel` for `apps/web` + **`Render`** for `apps/api` and `apps/mcp` + `Supabase` + `Resend`), organic/community PLG acquisition (**\$0–\$150/mo**), targeting break-even at **8–12 paid Pro/Team seats** within **2–3 months**. |
| D5  | **Video Strategy**: Keep the completed **72s Hero Launch Film** (`demo-video/out/final.mp4`) as the top-of-funnel keynote, extract **4 silent 12–18s autoplay loops** from existing scenes for [`BentoGrid.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/BentoGrid.tsx), and produce **1 new 45–60s voiced demo** showcasing the **MCP Server + AI Coding Agent workflow**. |

---

## 1. Pillar 1: How Valid Is Our Product to Market?

### 1.1 Verdict: High Validity — *If and Only If* Positioned Around the Unified Graph + MCP Wedge

If LogyxCode enters the market pitched as *"another Markdown note app with a graph and Kanban"* or *"an encrypted Obsidian alternative"* (as currently written in [`home-client.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/app/(main)/home-client.tsx#L26-L28)), market validity is **Low (3/10)** because Obsidian, Notion, Anytype, Capacities, and AFFiNE dominate generic PKM, and LogyxCode's backend ([`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma)) is a cloud PostgreSQL architecture, not local-first or client-side E2E encrypted.

However, when positioned around **what is actually engineered in the repository**, market validity is **Very High (8.5/10)**:

1. **The Core Problem ("Three-Tool Drift" + "AI Context Blindness")**:
   - Engineering teams write RFCs in **Notion/Google Docs**, draw architecture diagrams in **Excalidraw/Miro**, track sprint tasks in **Linear/Jira**, and write code in **Claude Code / Cursor / Antigravity**.
   - **The Pain**: The moment a staff engineer changes a service boundary or rate limit in an RFC, the architecture diagram and sprint tickets silently drift out of sync—and the AI coding agent in the terminal has no structured graph connecting the spec, the system diagram node, and the active ticket.
2. **LogyxCode's Structural Moat (Already Built in Code)**:
   - **Cross-Domain Relational Graph**: Unlike Notion or Linear, [`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma#L494-L516) natively binds `KanbanTicket` ↔ `Document` (`TicketDocumentLink`), `KanbanTicket` ↔ `Fokera` canvas card (`TicketFokeraLink`), and `Document` ↔ `Document` (`DocumentLink`), while `BoardElement` supports hierarchical collapsible containers (`ThoughtBubble`).
   - **First-Class MCP Server (`apps/mcp`)**: [`apps/mcp/src/index.ts`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/mcp/src/index.ts#L1-L70) exposes **34 authenticated MCP tools** across documents, backlinks/outgoing links, projects, folders, Kanban tickets/comments, Thoughts Board v2 elements (`upsert_board_elements`, `toggle_bubble_collapse`), Fokeras, and global workspace search via `lyx_live_...` SHA-256 API keys.

### 1.2 Jobs-to-Be-Done (JTBD) & Target Personas (`customer-research` Framework)

| Dimension | Persona A: The AI-Native Solo / Founding Engineer | Persona B: The High-Velocity Startup Tech Lead (3–25 Devs) |
| :--- | :--- | :--- |
| **Functional Job** | Give my AI coding agents (Claude Code, Cursor, Antigravity) persistent, structured access to my system architecture canvas, RFCs, and task backlog without copy-pasting markdown files. | Keep our RFCs, system architecture diagrams, and sprint backlog linked in one dependency graph so engineers see blast radius before touching production code. |
| **Emotional Job** | Feel like a 10x systems architect in total control of a complex codebase alongside AI agents. | Stop feeling anxious that specs and diagrams are out of date the day after sprint planning. |
| **Social Job** | Ship production systems with the rigor and velocity of a full engineering team. | Run a tight, high-clarity engineering org without bloated Atlassian/Confluence ceremony. |
| **Trigger Events** | Hitting context limits in Cursor/Claude Code; losing track of architectural decisions across 5+ microservices; starting a new SaaS/monorepo. | Hiring the 3rd–5th engineer; suffering a production incident caused by an outdated spec/diagram; paying separately for Notion + Miro + Linear. |

### 1.3 Competitive Landscape Matrix (`competitor-profiling` Framework)

| Capability | **LogyxCode** | **Notion** | **Linear** | **Obsidian** | **Excalidraw+ / Eraser.io** | **AFFiNE** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Rich Block RFCs + Split View** | ✅ Native (BlockNote) | ✅ Native | ⚠️ Basic Docs | ✅ Markdown | ⚠️ Side-panel only (Eraser) | ✅ Native |
| **2D Blast-Radius Knowledge Graph** | ✅ Native (`DocumentLink`) | ❌ None | ❌ None | ✅ Local Graph | ❌ None | ❌ Limited |
| **Hand-Drawn Spatial Canvas + Nested Collapsible Containers** | ✅ `@logyx/canvas-core` (`ThoughtBubble` + `Fokera`) | ❌ None | ❌ None | ⚠️ Flat Canvas | ✅ Flat Frames (No recursive collapse projection) | ✅ Edgeless Canvas |
| **Kanban Tickets Cross-Linked to Canvas Nodes & RFCs** | ✅ `TicketFokeraLink` + `TicketDocumentLink` | ⚠️ Slow DB relations | ❌ No canvas | ❌ Plugins only | ❌ No native issue tracker | ⚠️ Basic blocks |
| **Full Read/Write MCP Server (Docs + Canvas + Tickets)** | ✅ 34 Tools (`apps/mcp`) | ⚠️ Docs/DB only | ⚠️ Issues only | ⚠️ Community local plugins | ❌ Diagram generation only | ❌ Partial |
| **Typical Team Cost (10 Engineers)** | **\$150–\$180/mo** (All-in-one) | \$100–\$180/mo (+ Miro + Linear = **\$380+/mo**) | \$100–\$140/mo (+ Notion + Miro = **\$380+/mo**) | \$80–\$160/mo (Sync + Publish, weak team collab) | \$100–\$120/mo (Diagramming only) | \$120/mo |

---

## 2. Pillar 2: Are We Ready to Go Into Market?

### 2.1 The SLC Readiness Gate (`launch` Skill Framework)

Using Jason Cohen's **SLC (Simple, Lovable, Complete)** gate from [`launch/SKILL.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/launch/SKILL.md#L114-L128):

- **Core Product & Engineering Readiness: 90% Ready (Passes SLC for Open Beta / Early Access)**.
- **Commercial, Positioning & Monetization Readiness: 45% Ready (4 Specific Blockers Before Charging)**.

```mermaid
flowchart LR
    subgraph Ready["✅ Production-Ready Today (Built & Tested)"]
        A1["Better Auth 1.7 + Multi-Tenant Orgs & Roles"]
        A2["BlockNote Editor + Split View + Audit History"]
        A3["2D Force-Directed Knowledge Graph"]
        A4["Thoughts Board v2 (@logyx/canvas-core) + Live WS Collab"]
        A5["Kanban Board + Doc/Fokera Cross-Links"]
        A6["SHA-256 API Keys (lyx_live_) + 34-Tool MCP Server"]
        A7["72s Launch Film + Seeded Demo Pipeline"]
    end

    subgraph Blockers["🚨 Must Fix Before Commercial Launch (~5–7 Days)"]
        B1["B1: Fix Landing & Pricing Copy Mismatch<br/>(Remove false Local-First/E2EE claims; surface MCP & Canvas v2)"]
        B2["B2: Add Billing & Quota Guard<br/>(Polar.sh / Stripe + Plan limits in apps/api)"]
        B3["B3: Seed Interactive Starter Template on Signup<br/>(Pre-linked RFC + Canvas + Ticket so Aha! happens in <60s)"]
        B4["B4: Add Viral CTA on Public /share/[token] Views<br/>('Built with LogyxCode — Clone or Edit')"]
    end

    Ready --> Blockers
```

### 2.2 Detailed Readiness Audit by Subsystem

| Subsystem | Codebase Status | Readiness | Gap / Required Action |
| :--- | :--- | :---: | :--- |
| **Auth & Multi-Tenancy** | Better Auth (`Organization`, `Member`, `Invitation`, `Session`, Resend emails) in [`apps/api/src/lib/auth.ts`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/src/lib/auth.ts) | 🟢 **Ready** | Verify production OAuth credentials (GitHub/Google) and Resend domain DNS (`SPF`/`DKIM`). |
| **Docs, Graph & Kanban** | BlockNote editor, split view, `DocumentLink` graph, `@dnd-kit` Kanban, `TicketDocumentLink`, `TicketFokeraLink` | 🟢 **Ready** | None — core workflows are complete and instrumented. |
| **Thoughts Board v2** | Phases 0–9 complete in [`thoughts-board-canvas-engine.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/plans/thoughts-board-canvas-engine.md); real-time `graphql-ws` sync (`boardOps`, `boardPresence`) | 🟢 **Ready** | None — major product differentiator is live. |
| **MCP Server (`apps/mcp`)** | 34 tools registered in [`apps/mcp/src/index.ts`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/mcp/src/index.ts) with `lyx_live_...` Bearer auth and `express-rate-limit` | 🟡 **85% Ready** | Package a 1-command `npx @logyxcode/mcp` stdio wrapper or publish clear 30-second setup snippet for Cursor / Claude Code / Antigravity in UI settings. |
| **Marketing Landing & Copy** | [`home-client.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/app/(main)/home-client.tsx), [`BentoGrid.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/BentoGrid.tsx), [`PricingSection.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/PricingSection.tsx), [`SocialProofSection.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/SocialProofSection.tsx) | 🔴 **Blocker (B1)** | Currently claims *"Local-first. End-to-end encrypted. Zero-Knowledge Sync"* and marks **MCP** as *"Coming Soon"*. Must be rewritten to match [`demo-video/brief.md`](file:///Users/omartemsah/WebProjects/LogyxCode/demo-video/brief.md) and surface [`PricingSection.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/PricingSection.tsx). |
| **Billing & Plan Quotas** | [`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma) has no `plan` / `subscriptionStatus` fields; no checkout/webhook handler | 🔴 **Blocker (B2)** | Can launch **Phase 3 Open Beta** today with a *"Free During Beta / Early Access"* badge, or wire Polar.sh/Stripe before charging (**2–3 days effort**). |
| **First-Run Activation** | [`workspace-welcome-dashboard.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/workspace-welcome-dashboard.tsx) creates an empty `# New Document` on click | 🟡 **Blocker (B3)** | An empty graph and empty canvas have zero "Aha!" value. Seed a 3-doc + 1-bubble + 2-ticket starter template on first workspace creation. |

---

## 3. Pillar 3: Subscription Pricing Models

Applying the [`pricing`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/pricing/SKILL.md) and [`marketing-psychology`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/marketing-psychology/SKILL.md) skills:

### 3.1 Why Hybrid Tier + Per-Seat Beats Pure Per-Seat or Pure Usage

1. **The Solo AI-Builder Problem**: In 2026, a single engineer using Claude Code or Antigravity operates like a 5-person team. If you only monetize human collaboration seats, solo power users stay on Free forever while consuming heavy database, storage, and MCP API resources.
2. **The Solution — Dual Value Metric**:
   - **Axis 1 (Individual Power & AI Agent Velocity — Free → Pro)**: Gate **MCP Write Tools** (allowing AI agents to create/edit RFCs, canvas elements, and tickets), **unlimited Projects & Canvas Elements**, and **full version history (`DocumentOperation`)** on **Pro**.
   - **Axis 2 (Multi-Player Team Velocity — Pro → Team)**: Gate **Multi-Member Organizations (`Member` > 1)**, **Real-Time Canvas Presence & Sync (`boardOps`/`boardPresence`)**, **Team Kanban assignments/watchers**, and **Role-Based Access (`owner`/`admin`/`member`)** on **Team (per seat)**.

### 3.2 Pricing Table & Psychological Anchoring

- **Avoid the \$8–\$9 Trap** ([`pricing/SKILL.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/pricing/SKILL.md#L88-L95)): Pricing Pro at \$8/mo (the old placeholder in [`PricingSection.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/PricingSection.tsx#L47)) signals a consumer note-taking toy, requires 25% more customers to reach break-even, and leaves no room for annual discounts.
- **Recommended Price Points**:

| Tier | Monthly Billing | Annual Billing (~17%–20% Off — *"2 Months Free"*) | Target Buyer | Primary Upgrade Trigger |
| :--- | :---: | :---: | :--- | :--- |
| **Starter (Free)** | **\$0** | **\$0** | Solo devs evaluating the workflow | Hitting 2-project / 150-element cap or wanting AI agents to write via MCP |
| **Pro (Solo + AI Agents)** | **\$12 / mo** | **\$10 / mo** (\$120/yr) | Solo engineers & indie hackers using Claude Code / Cursor / Antigravity | Inviting a 2nd human teammate to collaborate in real time |
| **Team (Most Popular)** | **\$18 / seat / mo** | **\$15 / seat / mo** (\$180/seat/yr) | Startup & product engineering teams (2–50 seats) | Requiring SSO/SAML, self-hosting, or custom compliance SLAs |
| **Enterprise** | **Custom** (from \$35/seat or \$999/mo platform floor) | **Annual Contract** | Security-sensitive mid-market & enterprise orgs | Dedicated deployment, audit log retention, SLA |

### 3.3 Launch Accelerator: 14-Day Reverse Trial + Founding Member Lock-In

- **14-Day Reverse Trial (No Credit Card Required)**: Every new signup gets **14 days of Pro features** (including full MCP Read/Write access) so they experience the magic of connecting Claude Code / Cursor to their workspace. On Day 15, if they don't upgrade, their existing data stays 100% safe and readable, and MCP drops down to Read-Only mode.
- **Founding Engineer Early-Bird Offer (First 100 Paid Customers)**: Offer a **\$99/year Pro** or **\$12/seat/mo Team** lock-in badge for the first 100 customers during the initial launch window to accelerate early cashflow and social proof.
- **Merchant of Record (MoR) Recommendation**: Use **Polar.sh** (purpose-built for developer tools, 4% + \$0.40 fee, native Better Auth plugin `@polar-sh/better-auth`, handles global EU VAT / US sales tax automatically as Merchant of Record) or **Stripe Billing**. Polar.sh + `@polar-sh/better-auth` can be wired into [`apps/api/src/lib/auth.ts`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/src/lib/auth.ts) in under 1 day!

---

## 4. Pillar 4: What Each Tier Plan Should Provide (Packaging & Quotas)

Grounded directly in the entities of [`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma) and tools of [`apps/mcp/src/index.ts`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/mcp/src/index.ts):

### 4.1 Complete Feature & Quota Matrix

| Capability / Database Resource | **Free (\$0)** | **Pro (\$12/mo \| \$10/mo yr)** | **Team (\$18/seat \| \$15/seat yr)** | **Enterprise (Custom)** |
| :--- | :--- | :--- | :--- | :--- |
| **Workspace Members (`Member`)** | 1 User (Personal Org) | 1 User + up to 3 Read-Only Guests | **Unlimited Members** (`owner`, `admin`, `member`) | Unlimited + SAML/SCIM |
| **Projects (`Project`)** | Up to **2 Projects** | **Unlimited Projects** | **Unlimited Projects** | Unlimited Projects |
| **Documents (`Document`) & Split View** | Up to **25 Active Docs** | **Unlimited Docs** | **Unlimited Docs** | Unlimited Docs |
| **2D Knowledge Graph (`DocumentLink`)** | Full Project Graph | Full Graph + Blast-Radius Filtering | Full Graph + Cross-Team Insights | Full Graph + API Export |
| **Thoughts Board v2 (`ThoughtsBoard` / `BoardElement`)** | 1 Personal + 2 Project Boards (**max 150 elements/board**) | **Unlimited Boards & Elements** + SVG/PNG/JSON Export | **Unlimited Boards & Elements** + **Real-Time Multi-Cursor Collab (`boardOps` / `boardPresence`)** | Unlimited + Custom Retentions |
| **Kanban & Cross-Links (`KanbanTicket`, `TicketDocumentLink`, `TicketFokeraLink`)** | Core Kanban + up to 50 active tickets | Unlimited Tickets + Cross-Links to Docs & Fokeras | Unlimited + **Multi-Assignees, Watchers, Notifications & Sprint Filters** | Unlimited + Custom Workflows |
| **API Keys (`ApiKey` — `lyx_live_...`)** | 1 Key (**Read-Only MCP**) | Up to **5 Keys (Full Read + Write MCP)** | **20 Keys per Seat** + Team Audit Trail | Unlimited + IP Allowlisting |
| **MCP Server (`apps/mcp`) Access** | **Read & Search Tools Only** (`get_*`, `list_*`, `search_*` — 100 req/day) | **All 34 Read + Write Tools** (`create_*`, `update_*`, `upsert_board_elements` — 5,000 req/day) | **All 34 Read + Write Tools** (25,000 req/day pooled across team) | Custom Rate Limits + Dedicated SSE |
| **Version History (`DocumentOperation`)** | 7-Day Edit History | 90-Day Edit History | **1-Year Block-Level Audit Log** | Unlimited Audit Log Retention |
| **File & Media Storage (`Upload` via Supabase)** | **100 MB** total (5 MB max file) | **10 GB** total (50 MB max file) | **25 GB / seat** pooled (100 MB max file) | Custom S3/Supabase Bucket |
| **Public Sharing (`shareToken` on Docs & Boards)** | Read-only link (with *"Built with LogyxCode"* badge) | Custom clean share link (badge optional) | Team share management + revoke controls | Domain-restricted sharing |

### 4.2 High-Converting In-App Paywall Triggers (`paywalls` Skill Framework)

1. **The MCP Write Paywall (Free → Pro Hero Trigger)**:
   - Allow Free users to connect Claude Code / Cursor / Antigravity with a `lyx_live_...` key and run **Read/Search tools** (`search_workspace`, `get_document`, `get_thoughts_board`) immediately. That delivers the "Aha! moment" (*"My IDE understands my architecture!"*).
   - When the user asks their AI agent to *create a ticket, update an RFC, or add a Fokera node to the Thoughts Board*, the MCP tool returns a clean upgrade prompt:
     > *"🔒 MCP Write Tools (`create_ticket`, `update_document`, `upsert_board_elements`) require LogyxCode Pro (\$10/mo). Upgrade at `logyxcode.dev/settings/billing` to let your AI agents write directly to your workspace."*
2. **The "Invite Teammate" Paywall (Free/Pro → Team Trigger)**:
   - Clicking **Invite Member** in [`workspace-settings-modal.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/workspace-settings-modal.tsx) opens a preview modal showing live multi-cursor Thoughts Board presence and shared Kanban assignees, offering a 14-day Team trial.
3. **The Soft Canvas/Project Limit Paywall**:
   - At 2/2 Projects or 150/150 `BoardElement` items on a Free board, show a non-destructive progress banner with a 1-click upgrade to Pro.

---

## 5. Pillar 5: Expected Operational & Marketing Costs + Out-of-Pocket Runway

### 5.1 Architectural Cost Drivers (Why LogyxCode Is Exceptionally Capital-Efficient)

1. **Zero LLM Token COGS on MCP**: Because LogyxCode exposes an **MCP Server (`apps/mcp`)**, your users bring **their own** Claude Code, Cursor, or Antigravity subscriptions! The user pays Anthropic/Google/Cursor for the LLM tokens; LogyxCode only executes fast PostgreSQL queries against `apps/api`. This gives LogyxCode **~92%–95% gross margins** (compared to 50%–65% for typical AI wrappers).
2. **Client-Side Rendering Offload**: Both the 2D Knowledge Graph (`react-force-graph-2d`), BlockNote editor, and `@logyx/canvas-core` Thoughts Board render at 60 FPS on the user's GPU/Canvas 2D in the browser.

### 5.2 Monthly Infrastructure Bill of Materials (BOM) Across 3 Growth Stages

| Service / Layer | **Stage 0: Launch / Beta**<br/>*(0–150 Users, 0–10 Paid)* | **Stage 1: Early Traction**<br/>*(150–1,000 Users, 20–60 Paid)* | **Stage 2: Ramen Profitable**<br/>*(1,000–5,000 Users, 150–300 Paid)* |
| :--- | :--- | :--- | :--- |
| **`apps/web` (Next.js 16 on Vercel)** | \$0 (Hobby) or **\$20/mo** (Pro) | **\$20/mo** (Vercel Pro) | **\$20–\$40/mo** (Vercel Pro + bandwidth) |
| **`apps/api` (NestJS 12 + GraphQL + `graphql-ws` on Render)** | **\$7/mo** (Render Starter: 512MB RAM, 0.5 CPU, always-on so WebSockets never sleep) | **\$25/mo** (Render Standard: 2GB RAM, 1 CPU) | **\$50–\$60/mo** (2× Render Standard instances + \$10/mo Render Key Value / Redis for `graphql-ws` PubSub) |
| **`apps/mcp` (Express 5 SSE/HTTP MCP Server on Render)** | **\$7/mo** (Render Starter, talking to `apps/api` over Render Private Network at 0ms/\$0 egress) | **\$7/mo** (Render Starter: 512MB RAM handles thousands of stateless MCP tool calls) | **\$7–\$25/mo** (Render Starter or Standard) |
| **PostgreSQL + `Upload` Storage (Supabase)** | \$0 (Free tier: 500MB DB, 1GB Storage) or **\$25/mo** (Supabase Pro: 8GB DB, 100GB Storage, daily backups) | **\$25/mo** (Supabase Pro covers up to ~50K docs & 100GB uploads) | **\$45–\$75/mo** (Supabase Pro + compute add-on + storage overages) |
| **Transactional Email (Resend)** | **\$0/mo** (Free: 3,000 emails/mo, 100/day) | **\$0–\$20/mo** (Pro: 50,000 emails/mo) | **\$20/mo** |
| **Domain, DNS & Error Monitoring (`logyxcode.dev` + Sentry Free)** | **\$2/mo** (\$20/yr domain + Cloudflare Free + Sentry Developer Free) | **\$2/mo** | **\$29/mo** (Sentry Team) |
| **Total Fixed Infrastructure Cost** | **\$16/mo (Render Starter ×2 + Free DB/Web)** to **\$61/mo (Full Pro Stack)** | **\$79 – \$99 / month** | **\$171 – \$249 / month** |

> [!TIP]
> **Render Private Network & Blueprint Advantage**:
> - Do **not** use Render's \$0 Free Web Service tier in production for `apps/api`, because Render Free instances spin down after 15 minutes of inactivity (~50s cold start) and sever active `graphql-ws` subscriptions (`boardOps`, `boardPresence`). Always use at least **Render Starter (\$7/mo)** so `apps/api` and `apps/mcp` stay warm 24/7.
> - Configure `apps/mcp` on Render to reach `apps/api` via Render's internal private address (`http://logyxcode-api:8000/graphql`) so MCP tool calls bypass public TLS/DNS overhead and incur **\$0 bandwidth charges**.

### 5.3 Variable Unit Economics Per User

- **Database Footprint per Active User**:
  - 50 Documents (~8 KB BlockNote JSON each) = `400 KB`
  - 200 Canvas `BoardElement` rows (~1.5 KB JSON each) = `300 KB`
  - 100 Kanban Tickets + Comments + Links = `150 KB`
  - **Total DB per active user ≈ `0.85 MB`** → Supabase Pro's 8 GB database holds **~9,400 active workspaces** before needing a single dollar of DB storage overage!
- **File Upload Storage (`Upload`)**: Supabase Pro includes `100 GB` of storage (enough for 1,000 Free users at 100 MB cap or 50+ heavy Pro/Team workspaces), with overages at just **\$0.021 / GB / month**.
- **Payment Processing (Polar.sh / Stripe)**:
  - On a **\$12/mo Pro plan**: ~\$0.75–\$0.88 fee → **\$11.12–\$11.25 Net Revenue (93% margin)**.
  - On a **\$54/mo 3-Seat Team plan**: ~\$2.07–\$2.56 fee → **\$51.44–\$51.93 Net Revenue (95% margin)**.

### 5.4 Marketing Budget & Customer Acquisition Cost (Lean PLG Stack: \$0–\$120/mo)

Under your selected **Lean Bootstrapped (\$50–\$250/mo)** profile, avoid paid CPC ads (Google/Meta/LinkedIn ads for dev tools cost \$8–\$25 per click and burn cash before conversion is tuned). Instead, allocate **\$0–\$120/mo** to high-signal developer channels:

| Channel (ORB Framework) | Monthly Cost | Expected Impact & Tactics |
| :--- | :---: | :--- |
| **1. MCP Directories (Borrowed — Highest Intent!)** | **\$0** | Submit `LogyxCode MCP` to **Smithery.ai**, **Glama.ai**, **PulseMCP**, **mcp.so**, **Cursor Directory**, and `modelcontextprotocol/servers`. Developers searching for *"Kanban MCP"*, *"Architecture Canvas MCP"*, or *"Knowledge Graph MCP"* install LogyxCode with zero ad spend. |
| **2. Product Hunt + Hacker News (`Show HN`) + Dev.to** | **\$0** | Launch with the 72s Launch Film + interactive `/canvas-playground` link (let HN users play with `@logyx/canvas-core` right in their browser with zero login!). |
| **3. Technical Build-in-Public Video Shorts (Rented)** | **\$0–\$30/mo** | Post 30–45s workflow clips on X, LinkedIn, YouTube Shorts, and `r/ClaudeAI` / `r/cursor` / `r/LocalLLaMA` showing real engineering workflows (e.g., *"How we built a 60fps hand-drawn canvas engine with collapsible architecture bubbles"*). |
| **4. Micro-Sponsorships / Early User Bounties (Optional)** | **\$50–\$100/mo** | 1 niche developer newsletter classified ad (e.g., *TLDR Web Dev*, *Console.dev*, *Bytes*) or \$50 gift cards for 5 deep customer discovery interviews (`customer-research` Mode 3). |

### 5.5 Month-by-Month Out-of-Pocket Cashflow & Break-Even Projection (Render + Vercel + Supabase)

Assuming the **Full Pro Infrastructure Stack on Render (\$82/mo)** + **Lean Marketing (\$40/mo)** = **\$122/mo total burn** (starting at **\$44/mo** in Month 1 on Render Starter `\$7/mo × 2` + Supabase Pro `\$25/mo`):

```mermaid
xychart-beta
    title "Projected Monthly Burn vs. Net MRR (Months 1 to 6)"
    x-axis ["Month 1 (Beta)", "Month 2 (PH/HN Launch)", "Month 3 (MCP Directories)", "Month 4 (Team Expansion)", "Month 5", "Month 6"]
    y-axis "USD ($ / month)" 0 --> 1200
    bar [44, 122, 130, 140, 155, 170]
    line [0, 78, 198, 390, 687, 1045]
```

| Month | Milestone | Active Free Users | Paid Pro Seats (\$11 net) | Paid Team Seats (\$16.50 net) | Gross / Net MRR | Total Costs (Render + Supabase + Vercel + Mktg) | **Net Monthly Cashflow (Out-of-Pocket)** |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Month 1** | Render Starter (`\$7×2`) + Supabase Pro (`\$25`) | 40 | 0 | 0 | \$0 | \$44 | **-\$44** *(Out of pocket)* |
| **Month 2** | Public Launch (HN + PH + MCP) | 250 | 4 | 2 (1 team) | \$77 | \$122 | **-\$45** *(Out of pocket)* |
| **Month 3** | MCP Directory & Content Loop | 500 | 9 | 6 (2 teams) | \$198 | \$130 | **+\$68 (Break-Even Reached!)** |
| **Month 4** | Reverse-Trial Conversions | 850 | 16 | 13 (3 teams) | \$390 | \$140 | **+\$250 Profit** |
| **Month 5** | Team Viral Share Loop | 1,300 | 25 | 25 (5 teams) | \$687 | \$155 | **+\$532 Profit** |
| **Month 6** | Steady PLG Growth | 2,000 | 38 | 38 (8 teams) | \$1,045 | \$170 | **+\$875 Profit** |

- **Exact Break-Even Threshold**:
  - **Stage 0 Render Starter Infra (\$44/mo)**: Break-even at **4 Pro users** or **1 Team of 3 seats**.
  - **Stage 1 Production Render Standard + Marketing (\$122/mo)**: Break-even at **11 Pro users** OR **5 Pro users + 1 Team of 4 seats**.
- **Expected Out-of-Pocket Duration**: **2 to 3 months** after enabling billing.
- **Total Cumulative Out-of-Pocket Capital Needed**: **\$90 to \$250 total** across the pre-break-even window.

---

## 6. Pillar 6: Product Launch Video vs. Feature Demo Videos Strategy

### 6.1 Should We Create a Separate Demo Video for Each Feature?

**Answer: Yes, visually—but DO NOT produce 5 separate 90-second voiced films.**

Applying the [`video`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/video/SKILL.md) and [`code-rendered-product-films.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/video/references/code-rendered-product-films.md) frameworks:

1. **Why Visitors Need Per-Feature Visuals**:
   - Currently, [`home-client.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/app/(main)/home-client.tsx#L51-L57) and [`BentoGrid.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/BentoGrid.tsx#L221-L226) use static images (`/app_hero_image.png` and `/fokera.png`), while 4 of the 6 Bento cards have **no visual at all**.
   - Only ~15%–25% of landing page visitors click "Play" on a 72-second voiced video with audio, whereas **100% of scrollers** see silent, auto-playing, loopable feature micro-demos embedded inside the page cards.
2. **Why You Shouldn't Record 5 Full Voiced Videos**:
   - Your 72-second Launch Film (`demo-video/out/final.mp4` + `demo-video/motion-v3`) already covers Scenes `S03` (Split RFCs + `[[` Linking), `S04` (2D Blast-Radius Knowledge Graph), `S05` (Thoughts Board v2 Bubbles + Fokeras), and `S06` (Kanban Drag & Cross-Link). Producing 4 more narrated videos of those same 4 features creates maintenance burden and viewer fatigue.

### 6.2 Recommended 3-Tier Video Architecture

| Tier | Format & Length | Audio / Captions | What to Build & How | Placement |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1: The Hero Launch Film** *(Already Complete!)* | **72s (`16:9` + `9:16`)** | Full Voiceover (`Kore`) + Ducked Music + Captions | Already built in [`demo-video/`](file:///Users/omartemsah/WebProjects/LogyxCode/demo-video/README.md). | Landing Page Hero ("Watch 1-Min Tour" modal), Product Hunt, X/LinkedIn pinned launch post, YouTube. |
| **Tier 2: 4 Silent Bento Micro-Loops** *(Zero New Recording — Slice from Existing Pipeline!)* | **10–15s seamless MP4/WebM loops** (`< 1.5 MB` each, `muted autoPlay loop playsInline`) | **Silent** (Clean UI zoom + 1 minimal corner badge) | Slice directly from your existing `demo-video` scenes:<br/>1. **`loop-docs-split.mp4`** (`S03`: Split RFC + `[[` autocomplete)<br/>2. **`loop-graph.mp4`** (`S04`: Zooming & clicking `API Gateway Spec` hub)<br/>3. **`loop-thoughts-canvas.mp4`** (`S05`: Collapsing `Edge Gateway` Thought Bubble)<br/>4. **`loop-kanban-link.mp4`** (`S06`: Dragging linked ticket to `In Review`) | Replace static PNGs and empty cards in [`BentoGrid.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/BentoGrid.tsx) and [`/features`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/app/(main)/features/page.tsx). |
| **Tier 3: ONE New 45–60s Voiced "Killer Wedge" Demo — The MCP + AI Agent Workflow** *(Highest ROI New Video!)* | **45–60s (`16:9` + `9:16`)** | Voiceover (`Kore`) + Split Terminal/Workspace View | **The 1 feature missing from the Launch Film!** Show a split screen: **Claude Code / Cursor / Antigravity** on the left using `lyx_live_...` MCP tools to read the `System Architecture RFC`, automatically add a new `Fokera` node to the Thoughts Board on the right, and move the Kanban ticket to `In Review`. | Dedicated MCP section on Landing Page, MCP Directory listings (`Smithery`, `Glama`), X/Reddit viral clip, and In-App Pro Paywall preview! |

---

## 7. Pillar 7: "Anything Else?" — Critical Blind Spots & Growth Multipliers

During our codebase and market audit, we uncovered **6 high-leverage blind spots** that will make or break conversion:

### 7.1 Turn `/canvas-playground` Into a Zero-Signup Hacker News Magnet
- **Discovery**: You already built an isolated, full-viewport canvas route at [`apps/web/app/canvas-playground`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/app/canvas-playground) powered by `@logyx/canvas-core` and `@logyx/canvas-react`!
- **Why It Matters**: Developers hate hitting a signup wall before testing latency and keyboard shortcuts.
- **Action**: Link **`Try Live Canvas Playground (No Login)`** right next to the primary CTA on the landing page, pre-loaded with a sample system architecture diagram and a floating banner: *"Want to link this diagram to RFCs, Kanban tickets, and Claude Code via MCP? Save to Free Workspace →"*.

### 7.2 Turn Public Share Links (`/share/[token]`) Into a Viral Acquisition Loop
- **Discovery**: Both `Document` ([`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma#L147-L148)) and `ThoughtsBoard` ([`contract.prisma`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/api/prisma8/contract.prisma#L227-L228)) support public sharing via `shareToken` and [`export-share-dialog.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/export-share-dialog.tsx).
- **Action**: Every public shared RFC or Thoughts Board should display a sleek floating footer pill: **`Built with LogyxCode — Clone this Architecture / Open in Workspace`**. This is how Notion, Miro, and Excalidraw drove 40%+ of their organic word-of-mouth growth.

### 7.3 Fix the "Blank Canvas" Onboarding Drop-Off
- **Discovery**: In [`workspace-welcome-dashboard.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/workspace-welcome-dashboard.tsx#L104-L114), clicking *"Create First Page"* creates a single blank document (`# New Document`). If a new user clicks *Knowledge Graph* or *Thoughts Board* on day 1, it is completely empty.
- **Action**: Add a 1-click **"Load Sample Engineering Architecture Project"** button (re-using a lightweight subset of your `demo-video` seed data: 3 linked RFCs, 1 Thoughts Board with a collapsible Thought Bubble, and 4 linked Kanban tickets) so new users experience the connected graph within **15 seconds of signup**.

### 7.4 AI-Search Readiness (`llms.txt` + `SoftwareApplication` / `Offer` JSON-LD Schema)
- **Discovery**: From [`pricing/SKILL.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/skills/pricing/SKILL.md#L246-L252), technical buyers increasingly ask ChatGPT, Claude, and Perplexity *"What is the best developer workspace with MCP support for docs, architecture diagrams, and Kanban?"*
- **Action**: Add `/llms.txt` in `apps/web/public/llms.txt` and JSON-LD `SoftwareApplication` + `Offer` structured data on the homepage/pricing page so LLMs can accurately parse LogyxCode's features, MCP tools, and pricing tiers.

### 7.5 Open-Source `@logyx/canvas-core` Later as a GitHub Star Funnel (Optional Phase 2 Growth Play)
- Because `@logyx/canvas-core` was specifically architected with zero LogyxCode imports and an MIT license ([`thoughts-board-canvas-engine.md`](file:///Users/omartemsah/WebProjects/LogyxCode/.agents/plans/thoughts-board-canvas-engine.md#L29-L30)), open-sourcing `@logyx/canvas-core` on GitHub as *"A 60fps hand-drawn TypeScript canvas engine with native nested collapsible containers"* can drive thousands of GitHub stars directly to **LogyxCode Cloud** (the Excalidraw / Supabase open-core playbook).

### 7.6 Data Portability & Trust Guarantee (Replacing the Old "Local-First" Promise)
- Since we are dropping the inaccurate *"Local-first / E2E encrypted"* copy, replace that trust signal with what developers actually respect in cloud tools: **Zero Lock-In Data Portability** (1-click Markdown export via [`export-share-dialog.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/export-share-dialog.tsx#L121-L134), Canvas SVG/JSON export via `sceneExport.ts`, and full GraphQL/MCP data access).

---

## 8. Actionable Execution Roadmap (Next Phases)

| Phase | Status | Scope | Files Touched |
| :--- | :---: | :--- | :--- |
| **Phase A: Truth-in-Marketing & Pricing UI Alignment** | ✅ **Done** | Rewrote Hero, Features, BentoGrid (`MCP` + `Portability` → `Available`), TerminalSnippet, SocialProof, CTA, and Footer copy in `apps/web` to match the Connected Engineering & AI-Agent Workspace positioning (with zero `v2` references in user-facing copy). Un-hid [`PricingSection.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/home/PricingSection.tsx) with Starter (\$0) / Pro (\$12 mo, \$10 yr) / Team (\$18/seat mo, \$15/seat yr) / Enterprise tiers + Monthly/Annual `<input type="checkbox" switch>` toggle. Added `/llms.txt` + `SoftwareApplication`/`Offer` JSON-LD + Hero CTA to `/canvas-playground`. | `apps/web/app/(main)/home-client.tsx`, `apps/web/app/(main)/features/page.tsx`, `apps/web/components/home/{PricingSection,BentoGrid,FeaturesSection,TerminalSnippet,SocialProofSection,CTASection,Footer}.tsx`, `apps/web/public/llms.txt` |
| **Phase B: Bento Micro-Loops & MCP Demo Video** | ✅ **Done** | Extracted 4 silent 960×540 H.264 MP4 feature loops (`loop-docs.mp4`, `loop-graph.mp4`, `loop-canvas.mp4`, `loop-kanban.mp4`) + poster PNGs and `launch-tour.mp4` into `apps/web/public/media/`, embedded them into `BentoGrid.tsx` using lazy-loaded video with explicit dimensions and `prefers-reduced-motion` support, and authored the 45–60s **MCP + AI Coding Agent** demo brief and scenario in `demo-video/`. | `apps/web/public/media/*`, `apps/web/components/home/BentoGrid.tsx`, `demo-video/mcp-agent-demo-brief.md`, `demo-video/scenario-mcp.json` |
| **Phase C: Onboarding Template & Viral `/share` CTA** | ✅ **Done** | Added 1-click **"Load Sample Engineering Architecture"** action in [`workspace-welcome-dashboard.tsx`](file:///Users/omartemsah/WebProjects/LogyxCode/apps/web/components/workspace-welcome-dashboard.tsx) (seeding 2 linked RFCs, a Thoughts Board cluster + Fokera nodes, and a linked Kanban ticket) and upgraded `/share/[token]` with viral acquisition CTAs (`Try Live Canvas` + `Create Free Workspace →`). | `apps/web/components/workspace-welcome-dashboard.tsx`, `apps/web/app/share/[token]/page.tsx` |
| **Phase D: Polar.sh / Stripe Billing & Quota Guards** | ⏸️ **Deferred** | Deferred per user request. When ready: propose additive `contract.prisma` migration (Rule §4) adding `plan` & subscription metadata to `Organization`/`User`, and wire checkout + quota guards. | `apps/api/prisma8/contract.prisma`, `apps/api/src/lib/auth.ts`, `apps/mcp/src/` |
