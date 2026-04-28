# Sentinel Journal

## YYYY-MM-DD — IDOR in Kanban Entity Linking

**Type**: pattern
**File(s)**: apps/api/src/kanban/kanban.resolver.ts
**Vulnerability**: The mutations for linking entities (`linkDocumentToTicket`, `linkFokeraToTicket`, `addTicketAttachment`) verified the user had access to the `ticketId` but failed to verify access to the target (`documentId`, `fokeraId`, `uploadId`). This allowed an attacker to link any arbitrary entity to a ticket they own, and then query that ticket to extract metadata from the linked entities.
**Learning**: Always verify access to BOTH the source and target entities in relation-creating mutations.
**Prevention**: Implemented specific authorization helper methods (`assertCanAccessDocument`, `assertCanAccessFokera`, `assertCanAccessUpload`) and called them before creating the associations.
