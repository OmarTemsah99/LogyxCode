# Sentinel Journal

## YYYY-MM-DD — IDOR in Kanban Entity Linking

**Type**: pattern
**File(s)**: apps/api/src/kanban/kanban.resolver.ts
**Vulnerability**: The mutations for linking entities (`linkDocumentToTicket`, `linkFokeraToTicket`, `addTicketAttachment`) verified the user had access to the `ticketId` but failed to verify access to the target (`documentId`, `fokeraId`, `uploadId`). This allowed an attacker to link any arbitrary entity to a ticket they own, and then query that ticket to extract metadata from the linked entities.
**Learning**: Always verify access to BOTH the source and target entities in relation-creating mutations.
**Prevention**: Implemented specific authorization helper methods (`assertCanAccessDocument`, `assertCanAccessFokera`, `assertCanAccessUpload`) and called them before creating the associations.

## 2024-05-24 — IDOR in Bulk Thought Bubble Deletion

**Type**: pattern
**File(s)**: apps/api/src/thought-bubble/thought-bubble.service.ts
**Vulnerability**: The `deleteThoughtBubbles` mutation accepted an array of bubble IDs, but the authorization check only verified permissions against the first element in the array. This allowed an attacker to delete arbitrary thought bubbles they do not own by prepending an ID of a bubble they do own to the array.
**Learning**: In mutations that perform bulk operations over multiple IDs, verifying permissions on a single ID is insufficient and leads to IDOR vulnerabilities.
**Prevention**: Before applying changes in bulk, query all unique parent entities (e.g., boards) corresponding to the requested IDs and perform authorization checks on every affected entity in a `Promise.all` block.

## 2024-06-25 — Missing Board-level Validation in Bulk Deletion

**Type**: pattern
**File(s)**: `apps/api/src/fokera/fokera.service.ts`
**Vulnerability**: IDOR in GraphQL mutations where the resolver/service receives an array of target entity IDs (`ids: string[]`) alongside a parent entity ID (`boardId: string`). The service verified user permissions against the parent entity ID but failed to assert that the provided child entity IDs actually belonged to that authorized parent entity.
**Learning**: This pattern occurs frequently in bulk operation mutations (like deletions or moves) because it's easy to assume the provided `ids` map directly to the `boardId` sent by the client. An attacker can manipulate the request to pass a `boardId` they own alongside target `ids` they do not own.
**Prevention**: Whenever a mutation processes an array of IDs, strictly query the database for those entities, group/map their actual parent IDs, and ensure `checkEditPermission` (or equivalent authorization logic) is verified against *every unique parent ID* associated with the targets.
