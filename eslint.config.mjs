import js from "@eslint/js";
import reactPlugin from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import jsxA11y from "eslint-plugin-jsx-a11y";
import nextPlugin from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "omnilert/**",
      "v1/**",
      "v2/**",
      "evidence/**",
      // Third-party agent skills installed by `npx skills add` — not our code.
      ".agents/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: {
      react: reactPlugin,
      "react-hooks": reactHooks,
      "jsx-a11y": jsxA11y,
      "@next/next": nextPlugin,
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    settings: {
      react: { version: "19.0" },
      next: { rootDir: import.meta.dirname },
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // React Three Fiber declares its own JSX intrinsic elements (<points>,
    // <bufferAttribute>, <shaderMaterial>, ...) that react/no-unknown-property
    // and the cmdk primitives do not know about.
    files: ["src/components/portfolio/Hero/**/*.{ts,tsx}"],
    rules: {
      "react/no-unknown-property": "off",
    },
  },
  {
    files: ["src/components/ui/command.tsx"],
    rules: {
      "react/no-unknown-property": "off",
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    // shadcn/ui primitives are intentionally attribute-forwarding.
    files: ["src/components/ui/input.tsx", "src/components/ui/card.tsx"],
    rules: {
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    files: ["tailwind.config.ts"],
    rules: {
      // Tailwind configs are loaded by Tailwind's own CJS loader.
      "@typescript-eslint/no-require-imports": "off",
    },
  },
  {
    // Node scripts run outside the browser bundle, but their `page.evaluate()`
    // callbacks execute inside the browser — so both sets of globals are needed.
    files: ["scripts/**/*.{js,mjs}"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        Buffer: "readonly",
        __dirname: "readonly",
        __filename: "readonly",
        URL: "readonly",
        fetch: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        document: "readonly",
        window: "readonly",
        getComputedStyle: "readonly",
        navigator: "readonly",
      },
    },
  },
);
