import tseslint from "@typescript-eslint/eslint-plugin";
import tsparser from "@typescript-eslint/parser";

/** @type {import("eslint").Linter.FlatConfig[]} */
export default [
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "scratch/**",
      "scripts/**",
      "src/data/**",
      "**/*.mjs",
      "**/*.cjs",
    ],
  },

  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
        ecmaFeatures: { jsx: true },
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: "off",
    },
    plugins: {
      "@typescript-eslint": tseslint,
      "@next/next": { rules: { "no-img-element": { create: () => ({}) } } },
      "react-hooks": { rules: { "exhaustive-deps": { create: () => ({}) } } },
      "react": { rules: { "no-danger": { create: () => ({}) } } },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/ban-ts-comment": "off",
      "prefer-const": "warn",
      "no-undef": "off", // TypeScript handles this
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/adn_vault",
                "@/adn_vault/**",
                "**/adn_vault",
                "**/adn_vault/**",
                "@/adn_vault_staging",
                "@/adn_vault_staging/**",
                "**/adn_vault_staging",
                "**/adn_vault_staging/**",
              ],
              message: "adn_vault y adn_vault_staging fueron eliminados en RFC-004 Bloque 0 (respaldo en tag backup/pre-block0-adn-vault).",
            },
          ],
        },
      ],
    },
  },

  // Verificadores ejecutables en TypeScript (scripts/**.ts). El bloque global de
  // `ignores` mantiene `scripts/**` fuera de `npm run lint`; esta configuración
  // existe para que `eslint --no-ignore scripts/**.ts` tenga reglas reales y no
  // devuelva el falso verde "File ignored because no matching configuration".
  {
    files: ["scripts/**/*.ts"],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: "off",
    },
    plugins: {
      "@typescript-eslint": tseslint,
    },
    rules: {
      "@typescript-eslint/no-unused-vars": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "prefer-const": "warn",
      "no-undef": "off",
    },
  },
];
