# LogyxCode Frontend (Web)

The frontend is a [Next.js](https://nextjs.org/) 16+ application leveraging the latest features of the App Router and React Server Components.

## 🏗️ Architecture

- **App Router**: Uses file-based routing with Server Components as the default.
- **Apollo Client**: Manages GraphQL queries, mutations, and real-time subscriptions.
- **Zustand**: Client-side state management for navigation and local UI state.
- **TailwindCSS v4**: Modern utility-first styling.
- **ShadCN UI**: Accessible, high-quality UI components.

## 📜 Key Technical Rules

- **Server Components**: Prefer RSC for data fetching to minimize client-side JS.
- **State**: Use Zustand for complex cross-component state; preference for URL state where applicable.

## 🚀 Getting Started

1. **Environment Config**:
   Create a `.env` file with `NEXT_PUBLIC_API_URL` pointing to your running backend.

2. **Run Development Server**:

   ```bash
   pnpm dev
   ```

3. **GraphQL Types**:
   Run `pnpm codegen` in the root or in this directory to sync GraphQL types and generate hooks.

## 🛠️ Internal Tooling

- `pnpm lint`: Runs ESLint for code quality checks.
- `pnpm test`: Runs client-side unit tests.

---

*Refer to the root [README.md](../../README.md) for monorepo-wide information.*
