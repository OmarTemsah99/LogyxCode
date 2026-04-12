# Bolt Journal

## YYYY-MM-DD — Removed redundant author relation fetch in document links

**Type**: bottleneck
**File(s)**: apps/api/src/documents/documents.service.ts
**Learning**: Backend resolver queries for nested arrays (e.g. source -> author) can easily fetch unneeded relational data when the frontend GraphQL queries don't even request that nested object data.
**Action**: Replace `include` with `select` or just remove the nested `include` if the relation doesn't need to be eagerly loaded. Always check the `.queries.graphql` schema in `apps/web` to verify what data the client actually needs.
