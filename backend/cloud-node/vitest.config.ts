import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

// The default suite excludes destructive PostgreSQL integration fixtures;
// some unit fixtures still use ephemeral loopback listeners or child processes.
export default defineConfig({
  test: {
    // Web has its own lockfile. Sharing Vitest's default workspace cache lets
    // either runner invalidate the other's transforms while it is using them.
    fsModuleCachePath: fileURLToPath(new URL("./node_modules/.vitest-cache", import.meta.url)),
    include: ["test/**/*.test.ts"],
    // PostgreSQL integration fixtures reset dedicated databases. Require an
    // explicit opt-in, even when a test database URL happens to be present.
    exclude: [
      ...configDefaults.exclude,
      ...(process.env.HOROSA_RUN_PG_TESTS === "1" ? [] : ["test/**/*.integration.test.ts"]),
    ],
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
