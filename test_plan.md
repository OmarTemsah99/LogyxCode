1. **Identify the optimization target:** The `DocumentsService` in `apps/api/src/documents/documents.service.ts` frequently overfetches the full `User` object for the `author` relation via `include: { author: true }`. This happens in `document`, `createDocument`, `updateDocument`, `syncDocumentBlocks`, `getDocumentBacklinks`, `getDocumentOutgoingLinks`, and `publicDocument`.
2. **Implement the optimization:** I will replace `include: { author: true }` with a nested `select` statement that retrieves only the necessary User fields (e.g., `id`, `name`, `email`, `image`, `emailVerified`, `createdAt`, `updatedAt`). This matches the existing optimization pattern used in the Kanban and Organization services, preventing the database from fetching unused or sensitive User fields and reducing the payload size.
   - Example replacement:
     ```typescript
     include: {
       author: { select: { id: true, name: true, email: true, image: true, emailVerified: true, createdAt: true, updatedAt: true } }
     }
     ```
3. **Verify the change:** Run backend tests and type-checks to ensure the change does not introduce any regressions.
4. **Complete pre-commit steps:** Complete pre-commit steps to ensure proper testing, verification, review, and reflection are done.
5. **Submit the PR:** Create a PR with the title `⚡ Bolt: Optimize author relations in DocumentsService to prevent User overfetching`.
