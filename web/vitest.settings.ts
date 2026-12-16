import { configDefaults, type ViteUserConfig } from "vitest/config";
import { testProjects } from "./vitest.projects.ts";
import { testWorkerBudget } from "./vitest.runtime.ts";

export function webTestConfig(webDirectory: string): NonNullable<ViteUserConfig["test"]> {
  const includes = testProjects(webDirectory);
  return {
    // Older browser suites launch their own local Vite/HTTP servers. Keep
    // them available explicitly, but the default developer tests use no port.
    exclude: [
      ...configDefaults.exclude,
      ...(process.env.XUANYU_RUN_LISTENING_TESTS === "1" ? [] : ["**/*.browser.test.ts", "**/*-browser.test.ts"]),
    ],
    // Native threads preserve browser globals and cross-realm Response/Error
    // identity used by existing jsdom contracts. CLI --pool remains available.
    pool: "threads",
    maxWorkers: testWorkerBudget(),
    testTimeout: 30000,
    reporters: ["default", "../scripts/test-maintenance/progress-reporter.mjs"],
    deps: {
      optimizer: {
        client: {
          include: ["react", "react-dom", "@testing-library/react", "@testing-library/jest-dom"],
        },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          // CPU-heavy lunar/astronomical code pays for VM global lookups.
          // Native threads keep file isolation without that measured penalty.
          pool: "threads",
          environment: "node",
          setupFiles: ["./tests/setup.fetch.ts"],
          include: includes.unit,
        },
      },
      {
        extends: true,
        test: {
          name: "ui",
          environment: "jsdom",
          // Load jest-dom as a setup entry so Vitest 5 does not register its
          // assertion plugins twice through a transformed intermediate module.
          setupFiles: ["@testing-library/jest-dom/vitest", "./tests/setup.ts"],
          include: includes.ui,
        },
      },
    ],
  };
}
