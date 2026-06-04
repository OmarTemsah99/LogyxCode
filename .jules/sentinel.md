## 2026-06-01 — Add IDOR protection to bookmark creation and trash emptying

**Type**: pattern
**File(s)**: apps/api/src/bookmarks/bookmarks.service.ts, apps/api/src/uploads/uploads.service.ts
**Vulnerability**: An IDOR vulnerability existed in `toggleBookmark` because it didn't verify that a user had access to a document (or its project/organization) before allowing them to bookmark it. A similar issue existed in `emptyAllTrash` which didn't verify the user's workspace membership before executing cross-workspace destructive operations when a workspaceId was provided.
**Learning**: In resolvers that take an explicit `workspaceId` as an argument and allow it to be nullable, applying the `WorkspaceGuard` decorator might throw an exception on null inputs.
**Prevention**: Always manually verify the user's workspace membership within the service method via `prisma.member.findFirst` when `workspaceId` or a document ID is provided and standard resolvers guards cannot cover all cases (e.g., when the parameter is optional).

## 2026-06-04 — Add IDOR protection to emptyAllTrash

**Type**: pattern
**File(s)**: apps/api/src/uploads/uploads.service.ts
**Vulnerability**: An IDOR vulnerability existed in `emptyAllTrash` because it didn't verify the user's workspace membership before executing cross-workspace destructive operations when a workspaceId was provided.
**Learning**: In resolvers that take an explicit `workspaceId` as an argument and allow it to be nullable, applying the `WorkspaceGuard` decorator might throw an exception on null inputs.
**Prevention**: Always manually verify the user's workspace membership within the service method via `prisma.member.findFirst` when `workspaceId` or a document ID is provided and standard resolvers guards cannot cover all cases (e.g., when the parameter is optional).
