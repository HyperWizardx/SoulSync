import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      // shortcut: las reglas nuevas del React Compiler (react-hooks 7) quedan como aviso, no error; corregirlas antes de activar el compilador.
      ...Object.fromEntries(Object.entries(reactHooks.configs.recommended.rules).map(([rule, level]) =>
        [rule, rule === "react-hooks/rules-of-hooks" ? level : "warn"])),
      // Las rutas de TanStack exportan `Route = createFileRoute(...)({ component })`: no rompe el refresco.
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true, extraHOCs: ["createFileRoute", "createRootRoute", "createRootRouteWithContext"] }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  // Regla de Clean Architecture: el Dominio no depende de capas externas.
  {
    files: ["src/domain/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: ["react", "react-dom", "@/integrations/*", "@/infrastructure/*", "@/service/*", "@/presentation/*", "@/application/*"],
      }],
    },
  },
  // La Aplicación solo conoce el Dominio y lo Transversal.
  {
    files: ["src/application/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: ["react", "@/integrations/*", "@/infrastructure/*", "@/service/*", "@/presentation/*"],
      }],
    },
  },
);
