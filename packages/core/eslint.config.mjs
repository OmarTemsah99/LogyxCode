import { libraryConfig } from "@repo/eslint-config/library";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...libraryConfig,
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@nestjs/*",
                "@prisma/*",
                "@supabase/*",
                "resend",
                "pg",
                "better-auth",
                "better-auth/*",
                "@blocknote/*",
                "express",
                "graphql",
                "next",
                "react",
                "node:fs",
                "node:fs/promises",
                "node:path",
                "node:sqlite"
              ],
              message:
                "@logyx/core must remain framework-agnostic, pure, and free of infrastructure/IO dependencies."
            }
          ]
        }
      ]
    }
  }
];
