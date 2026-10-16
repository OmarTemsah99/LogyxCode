import { config as reactInternalConfig } from "@repo/eslint-config/react-internal";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...reactInternalConfig,
  {
    ignores: ["dist/**", "coverage/**", "node_modules/**"],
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
                "zustand",
                "@apollo/*",
                "better-auth",
                "better-auth/*"
              ],
              message:
                "@logyx/canvas-react must remain extractable and free of LogyxCode application dependencies."
            }
          ]
        }
      ]
    }
  }
];
