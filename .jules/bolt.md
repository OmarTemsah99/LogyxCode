## 2024-05-18 — Optimize large document fetching via Prisma select

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.service.ts, apps/api/src/documents/documents.service.ts
**Learning**: The `Document` model has very large properties `content` and `rawContent`. Fetching this model along with others utilizing Prisma's `include` results in over-fetching large data fields and bloats the transmission size, affecting query latency and memory usage.
**Action**: When fetching documents as relations (e.g., ticket attachments or document links), explicitly use a structured `select` statement containing the subset of required properties rather than `include: true`.

## 2024-04-16 — Replaced include with select in authorization check

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.resolver.ts
**Learning**: Discovered that `assertCanAccessDocument` was using `include: { project: true }` to fetch the entire document, including potentially massive `content` and `rawContent` columns (megabytes in size). This was unnecessarily pulling large payloads over the network for every document mutation and query just to perform an authorization check based on `project.organizationId`.
**Action**: Replaced `include: { project: true }` with `select: { id: true, projectId: true, project: { select: { organizationId: true } } }` to eliminate overfetching. Always check helper functions used across multiple resolvers for hidden data fetching inefficiencies.

## 2026-04-23 — GraphQL @ResolveField Duplicate Fetching

**Type**: bottleneck
**File(s)**: apps/api/src/thoughts-board/thoughts-board.service.ts
**Learning**: In NestJS GraphQL, if a service query uses Prisma `include` to eagerly load relations, those relations are sent in the payload. However, if the client requests those relations, the `@ResolveField` handlers will execute _anyway_ (unless explicitly coded to return early if the data exists). This causes N+1 queries _and_ massive payload overfetching if the client didn't even ask for the relations.
**Action**: Do not use Prisma `include` in service-level queries for heavy relational fields (like `fokeras`, `bubbles`, `content`) if they are exposed via GraphQL `@ResolveField`, unless the service logic specifically requires them for its own internal operations. Let the resolvers handle the fetching dynamically.

## 2024-05-18 — Use `select` over `include` when fetching relationships to avoid overfetching

**Type**: bottleneck
**File(s)**: apps/api/src/organizations/organizations.service.ts
**Learning**: In `organizations.service.ts`, `findUserOrganizations` fetched a user's memberships using `include: { organization: true }`. This unnecessarily fetched all scalar fields of the `Member` object just to access the `organization` relation, returning `Organization[]` and discarding the intermediate fields.
**Action**: Replaced `include: { organization: true }` with `select: { organization: true }` to fetch only the required relational data and eliminate the overhead of transmitting unused base `Member` fields.

## 2026-04-23 — Optimize large Fokera fetching in Kanban tickets

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.service.ts
**Learning**: The `Fokera` model contains a potentially large `content` (JSON) field. Fetching it via `fokeraLinks: { include: { fokera: true } }` in `findTicketById` unnecessarily overfetches this field when the client primarily needs the metadata (like id and name).
**Action**: Replaced `include: { fokera: true }` with a nested `select` that retrieves all scalar fields except `content`, improving database payload size and transmission speed.

## 2025-04-27 — GraphQL @ResolveField N+1 Regression Risk

**Type**: backfire
**File(s)**: apps/api/src/kanban/kanban.resolver.ts
**Learning**: When attempting to optimize Prisma `include` away from a service `findMany` query to prevent overfetching, do not blindly fall back to querying the database directly inside a GraphQL `@ResolveField` method. Because `@ResolveField` runs once for every item in the parent array, this creates a severe N+1 query problem, making performance significantly worse.
**Action**: Only remove `include` from `findMany` queries if you intend to use a DataLoader in the resolver, or if the field is rarely requested. Otherwise, the database roundtrips caused by the N+1 will eclipse the payload size savings of the `include`.

## 2025-05-18 — Resolve N+1 issues in Board Resolvers via DataLoader

**Type**: bottleneck
**File(s)**: apps/api/src/thought-bubble/thought-bubble.resolver.ts, apps/api/src/thoughts-board/thoughts-board.resolver.ts
**Learning**: Querying parent lists that recursively request nested relations (`fokeras`, `subBubbles`) via `findMany` inside `@ResolveField` handlers caused a severe O(N) database query bottleneck. Attempting to implement DataLoader in a default NestJS `@Injectable()` service created a singleton cache leak across all user requests.
**Action**: Implement `DataLoader` pattern for all related array collections within a `@Injectable({ scope: Scope.REQUEST })` service. Replace explicit `.findMany` logic in `@ResolveField` handlers with `.load()` to batch network queries down to O(1).

## 2024-05-19 — Replaced include with select in Kanban ticket real-time updates

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.service.ts
**Learning**: The `publishUpdate` method, called on nearly every ticket mutation (create, update, move, comments, etc.), used `include: { author: true, assignees: true, watchers: true }` to fetch the ticket. This unnecessarily fetched all fields for the entire `User` object for the author (which wasn't even used except for its ID), and all scalar fields for linked assignees and watchers, inflating the database payload.
**Action**: Replaced `include` with a precise `select` statement that retrieves only the necessary fields for the publish event and notifications (id, title, projectId, priority, status, and just the `userId` for assignees/watchers).

## 2024-05-18 — Modifying method signatures for type-safe select optimization

**Type**: rejected
**File(s)**: apps/api/src/documents/documents.service.ts
**Learning**: Attempting to replace `include: { author: true }` with a targeted `select` on the core `document()` method (which returns a `Document`) causes a type violation if the resulting object omits fields like `content` and `rawContent`. Bypassing this with `as unknown as Document` is extremely dangerous and guarantees runtime crashes if callers attempt to access the omitted properties.
**Action**: When replacing `include` with `select` to omit large fields, either ensure the method signature is updated to return a `Partial<Document>` (and all callers are audited to handle the missing fields safely), or only apply the optimization to methods where the return type is already explicitly typed to the subset of selected fields (e.g., within specific resolver methods or dedicated helper functions). Do not lie to the type system.

## 2024-05-18 — Avoid N+1 issues when querying ticket assignees

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban.resolver.ts, apps/api/src/dataloader/dataloader.service.ts
**Learning**: Querying `assigneeIds` and `assignees` dynamically using Prisma's `.findMany()` inside `@ResolveField` handlers caused a severe O(N) database query bottleneck when fetching multiple tickets via GraphQL.
**Action**: Implement the `DataLoader` pattern for the `ticketAssignee` model within the `@Injectable({ scope: Scope.REQUEST })` `DataloaderService`. Replace explicit `.findMany` logic in the `@ResolveField` handlers with `.load()` to batch network queries down to O(1).

## 2026-05-04 — Optimize Member Relation Queries

**Type**: bottleneck
**File(s)**: apps/api/src/organizations/organizations.service.ts
**Learning**: Replacing `include: { user: true }` with a top-level `select` causes type errors in Prisma because all parent scalar fields must be explicitly selected. This leads to unsafe type assertions (`as unknown as (Member & { user: User })[]`) which hide missing fields.
**Action**: When optimizing relation overfetching, keep the top-level scalar fields intact by using a nested select: `include: { user: { select: { id: true, name: true, email: true, image: true } } }`. This preserves type safety automatically.

## 2024-05-18 — N+1 Query in Project's documentCount Resolution

**Type**: bottleneck
**File(s)**: apps/api/src/projects/projects.resolver.ts, apps/api/src/dataloader/dataloader.service.ts
**Learning**: The `@ResolveField` for `documentCount` on the `Project` type used `projectsService.countDocuments(project.id)`. When querying `findMyProjects` which returns an array of projects, this triggered a distinct `COUNT` query for each project, resulting in an O(N) performance bottleneck (the N+1 query problem).
**Action**: Implement a DataLoader in `DataloaderService` specifically for batching aggregate counts. Leverage Prisma's `groupBy` functionality to efficiently fetch counts for an array of parent IDs in a single database round-trip (O(1)). Update the resolver to use this loader.

## 2024-05-08 — Asynchronous File I/O Optimization in Build Script
**Type**: optimization
**File(s)**: .agents/skills/nestjs-best-practices/scripts/build-agents.ts
**Learning**: Replacing synchronous file system calls (`fs.readFileSync`, `fs.readdirSync`) with asynchronous ones (`fs/promises`) and using `Promise.all` for concurrent file processing improves scalability and prevents event loop blocking. While sync can be faster for very small sets of local files due to lack of promise overhead, async is preferred for larger sets and non-blocking behavior.
**Action**: Refactored `readMetadata`, `readRules`, and `main` functions to use `async/await` and `fs/promises`.

## 2024-05-18 — Avoid DataLoader Type Violations from Partial Selects

**Type**: backfire
**File(s)**: apps/api/src/dataloader/dataloader.service.ts
**Learning**: Using a top-level `select` inside a DataLoader's Prisma query effectively creates a partial model (e.g., omitting `content`). However, DataLoader's type signature often expects the full model (e.g., `DataLoader<string, Fokera[]>`). In strict TypeScript configurations, returning a partial object where a full object is required causes compilation errors (`Property 'content' is missing in type...`).
**Action**: When applying `select` optimizations inside DataLoaders or generic service methods, explicitly cast the optimized object back to the expected type (e.g., `fokera as Fokera`) to satisfy the type system, ensuring that downstream consumers handle the missing fields appropriately.
## 2026-05-29 — Optimize DataLoader to prevent User overfetching

**Type**: bottleneck
**File(s)**: apps/api/src/dataloader/dataloader.service.ts
**Learning**: Using `include: { user: true }` inside DataLoader bulk queries (like `ticketAssignees`) causes Prisma to retrieve the entire `User` object (which includes fields that might be large, unnecessary, or sensitive like verification tokens). This drastically balloons memory usage and payload size across all Kanban queries.
**Action**: Replaced root-level relation `include` with a nested `select` pattern (e.g. `include: { user: { select: { id: true, name: true, email: true, image: true, emailVerified: true, createdAt: true, updatedAt: true } } }`). This perfectly preserves type-safety (as `select` combined with `include` auto-populates parent scalar fields) while trimming the fetched child object size. Always use nested select inside include for DataLoader user relations.

## 2023-10-27 — Dataloader Overfetching Optimization

**Type**: bottleneck
**File(s)**: apps/api/src/dataloader/dataloader.service.ts
**Learning**: The Dataloader service frequently overfetches full `User` records (e.g. `include: { user: true }`) for nested relation loaders like `createAssigneesByTicketIdLoader`. This overfetch unnecessarily burdens the database with extracting full user models containing fields the frontend rarely needs (e.g. `emailVerified`, timestamps).
**Action**: Replaced `include: { user: true }` with nested selects `include: { user: { select: { id: true, name: true, email: true, image: true } } }` for relation loaders that return User data.

## 2025-05-18 — Remove Redundant TooltipProviders

**Type**: bottleneck
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketComments.tsx, apps/web/components/ThoughtsBoard/ThoughtBubbleNode.tsx
**Learning**: Using `<TooltipProvider>` inside deeply nested components or mapped arrays (like comment lists) creates significant performance bloat. It mounts redundant context providers and sets up global event listeners per item, increasing memory use and slowing down re-renders in the browser.
**Action**: Use a single `<TooltipProvider>` higher up in the component tree (e.g., in `RootLayout` at `app/layout.tsx`). For isolated child components that need custom delays, override it directly on the `<Tooltip delayDuration={X}>` component rather than wrapping it in a new provider.

## 2025-05-18 — Avoid Overfetching Unselected Child Records During Import

**Type**: bottleneck
**File(s)**: apps/api/src/thoughts-board/thoughts-board.service.ts
**Learning**: Using `include: { fokeras: true, bubbles: true }` to load a parent board and all its nested models into memory just to filter down to a user-selected subset (`fokeraIds`, `bubbleIds`) causes massive unnecessary database payloads (especially for large fields like `content`).
**Action**: Drop the relational `include`. Fetch the parent, pre-calculate the subset of required child IDs, and fetch *only* those required records explicitly via `findMany({ where: { id: { in: ... } } })`. Be sure to gracefully fallback to fetching all if no filter subset was provided.

## 2026-05-29 — Optimize Author Overfetching in DocumentsService

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.service.ts
**Learning**: Using `include: { author: true }` in Prisma queries within `DocumentsService` causes the database to overfetch the entire `User` object, including potentially sensitive or unnecessary fields, which inflates the database payload and memory usage across several document operations (create, update, fetch links).
**Action**: Consistently replace `include: { author: true }` with a nested `select` pattern (e.g., `include: { author: { select: { id: true, name: true, email: true, image: true, emailVerified: true, createdAt: true, updatedAt: true } } }`). This preserves type safety while significantly reducing the payload size.
## 2026-05-29 — Optimize O(n²) array inclusion checks

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.service.ts, apps/api/src/thoughts-board/thoughts-board.service.ts
**Learning**: Using `Array.prototype.includes` within `filter` loops creates an $O(n^2)$ time complexity bottleneck, especially when dealing with potentially large arrays of IDs (like document links or cloned entities).
**Action**: Pre-compute a `Set` from the target array before the loop, and use `Set.prototype.has` for $O(1)$ lookups, reducing overall complexity to $O(n + m)$. Always look for nested array iterations masquerading as single loops via array methods.

## 2026-05-29 — Optimize O(n²) array inclusion checks on frontend

**Type**: bottleneck
**File(s)**: apps/web/components/KanbanBoard/KanbanBoard.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketMainInfo.tsx, apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Using `Array.prototype.includes` within `filter` loops inside `useMemo` hooks (like checking if a member ID is in `selectedAssigneeIds`) creates an $O(N \times M)$ time complexity bottleneck. On large boards with many members and tickets, this can cause significant UI lag during re-renders.
**Action**: Pre-compute a `Set` from the array before the filter loop, and use `Set.prototype.has` for $O(1)$ lookups, reducing overall complexity to $O(N + M)$. Wrap the derivation in `useMemo` so the `Set` is only recomputed when the array actually changes.
## 2026-05-29 — Optimize Search Service Relation Overfetching

**Type**: bottleneck
**File(s)**: apps/api/src/search/search.service.ts
**Learning**: Using `include: { relation: { select: ... } }` in Prisma queries (like `firstMembership` and `bookmarks` in `buildWorkspaceContext`) fetches all scalar fields of the parent model. When those parent fields are unused (e.g. only extracting the relation), this leads to unnecessary data transfer and memory overhead.
**Action**: Replaced `include` with `select` at the top level when only the nested relation's fields are needed. For example, `select: { organization: { select: ... } }` or `select: { document: { select: ... } }`. This strictly limits the database payload to only the fields requested.
## 2026-05-31 — Optimize Kanban Cleanup Cron Query

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban-cleanup.service.ts
**Learning**: Fetching entire entities (especially those with `Json` fields like `KanbanTicket.description`) in background cron jobs that operate on unbounded result sets (e.g., all completed tickets) creates massive memory pressure and potential OOM crashes.
**Action**: Always use a targeted `select` statement to fetch only the fields required for the background processing logic (e.g., `id`, `completedAt`, `dueDate`).

## 2026-06-03 — Avoid Adding Fields to Existing Selects

**Type**: rejected
**File(s)**: apps/api/src/dataloader/dataloader.service.ts
**Learning**: When attempting to optimize relation overfetching by replacing `include: { user: true }` with a nested `select`, first verify if a nested `select` is *already* in place. If the code is currently using a targeted `select` (e.g. `select: { id: true, name: true, email: true, image: true }`), adding additional fields like `emailVerified`, `createdAt`, or `updatedAt` just to satisfy an overly broad TypeScript generic (like `User`) is counter-productive. It increases the database payload size and defeats the purpose of the optimization.
**Action**: If a targeted `select` is already present, do not expand it to satisfy types. Instead, address type errors by adjusting the generic type signatures or using `as unknown as Type` if necessary, keeping the database payload as small as possible.
## 2026-05-31 — Optimize Array.prototype.some lookup within .filter loop in TicketSidebar

**Type**: bottleneck
**File(s)**: apps/web/components/KanbanBoard/TicketDialog/TicketSidebar.tsx
**Learning**: Filtering an array by checking `.some()` against another array inside the `.filter()` predicate results in an $O(n \times m)$ time complexity. This causes severe re-render lag when the ticket dialog renders many documents and fokeras.
**Action**: Wrap the extracted target IDs in a `Set` using `useMemo` so that the `.filter()` loop can perform $O(1)$ lookups via `.has()`. This ensures the complexity drops to $O(n + m)$.
## 2026-06-02 — Optimize Kanban Cleanup Cron Query

**Type**: bottleneck
**File(s)**: apps/api/src/kanban/kanban-cleanup.service.ts
**Learning**: Fetching entire entities (especially those with `Json` fields like `KanbanTicket.description`) in background cron jobs that operate on unbounded result sets (e.g., all completed tickets) creates massive memory pressure and potential OOM crashes.
**Action**: Always use a targeted `select` statement to fetch only the fields required for the background processing logic (e.g., `id`, `completedAt`, `dueDate`).
## 2026-06-03 — Optimize O(n²) array inclusion checks on frontend during Drag and Drop

**Type**: bottleneck
**File(s)**: apps/web/components/KanbanBoard/KanbanColumn.tsx
**Learning**: Using `Array.prototype.includes` within `onDragMove` callback (like `ticketIds.includes(overId)`) creates an $O(N)$ lookup on every single mouse movement frame, significantly reducing the frame rate during drag and drop operations in the Kanban board.
**Action**: Pre-compute a `Set` from the array using `useMemo` (e.g., `const ticketIdsSet = useMemo(() => new Set(ticketIds), [ticketIds])`), and use `Set.prototype.has` for $O(1)$ lookups, drastically reducing the CPU overhead of drag and drop events.
## 2026-06-10 — Optimize nested array filtering in tree traversal

**Type**: bottleneck
**File(s)**: apps/api/src/thoughts-board/thoughts-board.service.ts
**Learning**: Using `.filter()` inside a recursive function creates an O(N²) bottleneck, particularly detrimental when processing unbounded or deeply nested hierarchical structures like graph/tree nodes in memory.
**Action**: Pre-compute a parent-to-children Map (adjacency list) in O(N) time before recursion to enable O(1) lookups during traversal, significantly improving scaling performance.
