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
                "@repo/*",
                "@/*",
                "next",
                "next/*",
                "react",
                "react-dom",
                "zustand",
                "@apollo/*",
                "better-auth",
                "better-auth/*"
              ],
              message:
                "@logyx/canvas-core must remain framework-agnostic and free of LogyxCode application dependencies."
            }
          ]
        }
      ]
    }
  }
];
