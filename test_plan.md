1. **Identify the optimization target:** The `documentCount` field on the `Project` type in `apps/api/src/projects/projects.resolver.ts` uses `this.projectsService.countDocuments(project.id)`, which causes an N+1 query problem when fetching a list of projects (`findMyProjects`).
2. **Implement DataLoader for documentCount:**
    - Update `DataloaderService` in `apps/api/src/dataloader/dataloader.service.ts` to add a new loader `createDocumentCountByProjectIdLoader`.
    - This loader will fetch the counts for multiple project IDs using Prisma's `groupBy` or by querying the `Document` model and mapping the results to the respective project IDs to achieve O(1) query performance instead of O(N).
3. **Update `ProjectsResolver`:**
    - Inject `DataloaderService` into `ProjectsResolver`.
    - Update the `@ResolveField(() => Int) async documentCount` method to use the new dataloader instead of calling `this.projectsService.countDocuments`.
4. **Update `ProjectsModule`:**
    - Import `DataloaderModule` in `ProjectsModule` so that `DataloaderService` can be injected.
5. **Run tests & verification:**
    - Run API tests: `cd apps/api && pnpm test`
    - Run Web types & lint: `cd apps/web && pnpm lint && pnpm check-types`
    - Verify monorepo build: `pnpm build`
6. **Pre-commit step:**
    - Complete pre-commit steps to ensure proper testing, verification, review, and reflection are done.
7. **Submit the PR:**
    - Title: `⚡ Bolt: Replace N+1 query for project documentCount with DataLoader`
    - Description includes What, Why, Impact (reduces DB queries when fetching project list from O(N) to O(1)), and Measurement.
