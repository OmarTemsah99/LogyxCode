# LogyxCode – Application Domain Ontology

This document provides the authoritative, exhaustive domain ontology of the LogyxCode platform. It outlines the core entities, relationships, state machines, operational boundaries, and cross-system linkage patterns across the monorepo.

---

## 1. Executive Platform Overview

**LogyxCode** is a collaborative developer workspace uniting **knowledge base documentation**, **visual canvas ideation (Thoughts Board)**, **connected bidirectional graph linking**, and **agile Kanban task management** within a multi-tenant organization structure.

```mermaid
graph TD
    Org[Organization] --> Proj[Project]
    Proj --> Folders[Folders Tree]
    Folders --> Docs[Documents]
    Proj --> Board[Thoughts Board]
    Board --> Bubbles[Thought Bubbles]
    Board --> Fokeras[Fokeras]
    Board --> Strings[Red Strings]
    Proj --> Kanban[Kanban Board]
    Kanban --> Columns[Columns]
    Columns --> Tickets[Tickets]
    Tickets -.->|Cross-link| Docs
    Tickets -.->|Cross-link| Fokeras
    Docs -.->|Bidirectional Graph| Docs
```

---

## 2. Core Domain Layers

### Layer A: Identity, Authentication & Security

Governed by Better Auth and PostgreSQL persistence.

| Entity             | Primary Key   | Description & Semantics                                                                                                                    |
| :----------------- | :------------ | :----------------------------------------------------------------------------------------------------------------------------------------- |
| **`User`**         | `String` (ID) | Core user profile (`name`, `email`, `image`, `emailVerified`). References created projects, documents, boards, tickets, and notifications. |
| **`ApiKey`**       | `cuid()`      | Machine-to-machine and IDE integration token. Prefixed with `lyx_live_`. Only the SHA-256 hash (`keyHash`) is persisted.                   |
| **`Session`**      | `String` (ID) | Active user login session holding `token`, `userId`, `ipAddress`, `userAgent`, and `activeOrganizationId`.                                 |
| **`Account`**      | `String` (ID) | OAuth provider link (GitHub, Google, credentials) storing access/refresh tokens.                                                           |
| **`Verification`** | `String` (ID) | Ephemeral verification token for email validation and password recovery.                                                                   |

---

### Layer B: Multi-Tenancy & Workspace Governance

| Entity             | Primary Key   | Description & Semantics                                                                                                                            |
| :----------------- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`Organization`** | `String` (ID) | Top-level tenant boundary (`name`, `slug`, `logo`, `metadata`). Projects, memberships, and invitations belong to an Organization.                  |
| **`Member`**       | `String` (ID) | Links `User` to `Organization` with a defined role: `owner`, `admin`, or `member`.                                                                 |
| **`Invitation`**   | `String` (ID) | Pending, accepted, or canceled invitation to join an Organization with an assigned role.                                                           |
| **`Project`**      | `cuid()`      | Primary functional unit within an organization. Owns documents, folders, thoughts boards, and kanban boards. Supports soft-deletion (`deletedAt`). |

---

### Layer C: Hierarchical Knowledge & Document Graph

| Entity                  | Primary Key | Description & Semantics                                                                                                                                                                                                                                    |
| :---------------------- | :---------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`Folder`**            | `cuid()`    | Nested hierarchical folder tree (`parentId` → `children`). Soft-deletable (`deletedAt`). Belongs to a `Project`.                                                                                                                                           |
| **`Document`**          | `cuid()`    | Rich-text document. Stores structured block content in `content: Json` (BlockNote) and searchable text in `rawContent`. Features an auto-incrementing integer `sid` for clean URL routing, `version` tracking, and optional public sharing (`shareToken`). |
| **`DocumentOperation`** | `cuid()`    | Granular operational log tracking block-level transformations (`insert`, `update`, `delete`) with `beforeData` and `afterData` snapshots.                                                                                                                  |
| **`DocumentLink`**      | `cuid()`    | Directed semantic link between a source document and a target document. Used to construct the interactive 2D graph view (`react-force-graph-2d`). Unique constraint on `[sourceId, targetId]`.                                                             |
| **`Bookmark`**          | `cuid()`    | User quick-access pin linking a `User` to a `Document`, denormalized with `projectId` for high-speed workspace querying.                                                                                                                                   |

---

### Layer D: Visual Ideation (Thoughts Board)

The Thoughts Board is an infinite 2D canvas for freeform brainstorming, system architecture diagrams, and ideation.

| Entity              | Primary Key       | Description & Semantics                                                                                                                                                                                           |
| :------------------ | :---------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`ThoughtsBoard`** | `cuid()`          | Canvas workspace. Can be `TEAM` (scoped to a `Project`) or `PERSONAL` (scoped to a `User`). Stores visual connection data in `strings: Json`.                                                                     |
| **`Fokera`**        | `cuid()`          | Floating canvas node/card. Holds rich JSON content, canvas coordinates (`positionX`, `positionY`), dimensions (`width`, `height`), and an optional background `color`. May be contained within a `ThoughtBubble`. |
| **`ThoughtBubble`** | `cuid()`          | Canvas grouping boundary/cluster (`label`, `color`, `positionX`, `positionY`, `width`, `height`). Supports recursive nesting via parent/sub-bubble relations.                                                     |
| **`RedString`**     | In `strings` JSON | Semantic or visual connection linking two canvas items (Fokeras or Bubbles) with labels and line coordinates.                                                                                                     |

---

### Layer E: Agile Project & Task Management (Kanban)

| Entity                 | Primary Key | Description & Semantics                                                                                                                                                             |
| :--------------------- | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`KanbanColumn`**     | `cuid()`    | Stage column within a project board (`name`, `color`, `position`).                                                                                                                  |
| **`KanbanTicket`**     | `cuid()`    | Work item holding `title`, `description: Json`, `status` (pointing to `KanbanColumn.id`), `priority` (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), `position`, `dueDate`, and `completedAt`. |
| **`TicketComment`**    | `cuid()`    | Discussion message authored by a `User` on a specific `KanbanTicket`.                                                                                                               |
| **`TicketAssignee`**   | `cuid()`    | Multi-assignee link between a `KanbanTicket` and a `User`.                                                                                                                          |
| **`TicketWatcher`**    | `cuid()`    | Subscribes a `User` to receive notifications on ticket state changes and comments.                                                                                                  |
| **`TicketAttachment`** | `cuid()`    | Links a `KanbanTicket` to an `Upload` asset.                                                                                                                                        |

---

### Layer F: Cross-System Linkage (Unified Graph)

LogyxCode's primary architectural strength is cross-domain interoperability:

```mermaid
flowchart LR
    Ticket[Kanban Ticket] -->|TicketDocumentLink| Doc[Document]
    Ticket -->|TicketFokeraLink| Fokera[Canvas Fokera]
    Doc -->|DocumentLink| TargetDoc[Target Document]
    Fokera -->|Contained In| Bubble[Thought Bubble]
```

1. **`TicketDocumentLink`**: Connects work tickets directly to functional specifications or technical documents.
2. **`TicketFokeraLink`**: Binds tickets to architectural nodes or sticky notes on the canvas board.
3. **`DocumentLink`**: Connects documents to each other, forming a traversable knowledge web.

---

### Layer G: Assets, Storage & Activity Feeds

| Entity             | Primary Key | Description & Semantics                                                                                                                                                                                                     |
| :----------------- | :---------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`Upload`**       | `cuid()`    | Media file stored on Supabase Storage. Tracks `key`, public CDN `url`, `mimeType`, `size`, `type` (`IMAGE`, `VIDEO`, `FILE`), and `context` (`EDITOR_INLINE`, `DOCUMENT_ATTACHMENT`, `USER_AVATAR`, `TICKET_ATTACHMENT`).   |
| **`Notification`** | `cuid()`    | Event record dispatched to a recipient `userId` triggered by an `actorId`. Encapsulates `type` (`TICKET_CREATED`, `COMMENT_ADDED`, `DOC_UPDATED`), target IDs (`projectId`, `ticketId`, `docId`), priority, and read state. |

---

## 3. Operational Lifecycles & State Transitions

### Document Soft-Delete Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Active: Created
    Active --> Updated: Edit / Version Bump
    Active --> Trashed: Soft Delete (deletedAt = now())
    Trashed --> Active: Restore (deletedAt = null)
    Trashed --> [*]: Hard Purge (Admin Only)
```

### Kanban Ticket State Machine

```mermaid
stateDiagram-v2
    [*] --> Backlog: Created in initial column
    Backlog --> InProgress: Dragged / Assigned
    InProgress --> InReview: Status changed
    InReview --> Done: Completed (completedAt = now())
    Done --> InProgress: Reopened (completedAt = null)
```
