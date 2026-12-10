import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

export default defineConfig([
  ...next,
  ...typescript,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/db/**", "src/repositories/**", "src/validation/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [
          { group: ["zod", "zod/**"], message: "Define schemas in src/validation." },
          { group: ["drizzle-orm", "drizzle-orm/**", "**/db", "**/db/**"], message: "Access PostgreSQL through a repository in src/repositories." },
        ],
      }],
    },
  },
  globalIgnores([".next/**", "out/**", "next-env.d.ts"]),
]);
