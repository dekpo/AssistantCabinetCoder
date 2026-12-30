import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "node_modules/",
      "out/",
      "**/*.vsix",
      // The measures' scripts, kept as they ran (D-143 point 13), and the outside tasks'
      // fixture, whose files are data (Lot L02, D-146): neither is the extension's code.
      "docs/measures/",
      "test/fixtures/outside-tasks/",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
);
