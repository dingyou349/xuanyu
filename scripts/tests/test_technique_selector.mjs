import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { strict as assert } from "node:assert";
import test from "node:test";

const repo = fileURLToPath(new URL("../../", import.meta.url));

function copySelector(root) {
  mkdirSync(join(root, "scripts", "test-maintenance"), { recursive: true });
  copyFileSync(join(repo, "scripts", "test-technique.mjs"), join(root, "scripts", "test-technique.mjs"));
  copyFileSync(join(repo, "scripts", "test-maintenance", "migrations.mjs"), join(root, "scripts", "test-maintenance", "migrations.mjs"));
}

test("worker budgets reach full, technique, and related runs without forcing serial execution", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "horosa-tech-workers-")));
  assert.equal(dirname(root), realpathSync(tmpdir()));
  assert.ok(basename(root).startsWith("horosa-tech-workers-"));
  try {
    mkdirSync(join(root, "scripts"), { recursive: true });
    mkdirSync(join(root, "web", "src", "ai"), { recursive: true });
    mkdirSync(join(root, "web", "tests"), { recursive: true });
    mkdirSync(join(root, "web", "node_modules", "vitest"), { recursive: true });
    copySelector(root);
    writeFileSync(join(root, "web", "src", "ai", "chat.ts"), "export {};\n");
    writeFileSync(join(root, "web", "tests", "ai-chat.test.ts"), "export {};\n");
    writeFileSync(join(root, "web", "node_modules", "vitest", "vitest.mjs"),
      "console.log('CAPTURED_ARGS=' + JSON.stringify(process.argv.slice(2)));\n");
    const launch = (args) => spawnSync(process.execPath, ["scripts/test-technique.mjs", ...args], { cwd: root, encoding: "utf8" });
    const captured = (args) => {
      const result = launch(args);
      assert.equal(result.status, 0, result.stderr);
      const line = result.stdout.split("\n").find((line) => line.startsWith("CAPTURED_ARGS="));
      assert.ok(line, result.stdout);
      return JSON.parse(line.slice("CAPTURED_ARGS=".length));
    };
    assert.deepEqual(captured(["--full"]), ["run"], "default inherits the project worker budget");
    assert.deepEqual(captured(["--full", "--workers", "12"]), ["run", "--maxWorkers=12"]);
    const technique = captured(["--tech", "ai", "--workers", "8"]);
    assert.ok(technique.includes("tests/ai-chat.test.ts"));
    assert.ok(technique.includes("--maxWorkers=8"));
    assert.deepEqual(captured(["--tech", "ai", "--focus", "chat", "--watch"]),
      ["watch", "--reporter=default", "tests/ai-chat.test.ts"]);
    const related = captured(["--tech", "ai", "--related", "--workers", "16"]);
    assert.equal(related[0], "related");
    assert.ok(related.includes("--run"));
    assert.ok(related.includes("src/ai/chat.ts"));
    assert.ok(related.includes("--maxWorkers=16"));
    for (const value of ["0", "-1", "65", "1.5", "abc", "1e1"]) {
      const result = launch(["--full", "--workers", value]);
      assert.equal(result.status, 2, value);
      assert.doesNotMatch(result.stdout, /CAPTURED_ARGS=/, value);
    }
    assert.equal(launch(["--full", "--workers"]).status, 2);
    assert.equal(launch(["--full", "--workers", "8", "--workers", "12"]).status, 2);
    assert.equal(launch(["--changed", "--watch"]).status, 2);
    assert.equal(launch(["--tech", "ai", "--related", "--watch"]).status, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("direction related plan includes source files directly under the technique directory", () => {
  const run = spawnSync(process.execPath, ["scripts/test-technique.mjs", "direction", "--related", "--plan"], {
    cwd: repo, encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal((run.stdout.match(/▸ related（import 图）/g) || []).length, 1, "plan must not fall through to changed-files mode");
  assert.match(run.stdout, /src\/direction\/AstroMichonPanel\.tsx/);
});

test("archive plans cover biographies and stories and support focusing the edited feature", () => {
  const plan = (...args) => {
    const result = spawnSync(process.execPath, ["scripts/test-technique.mjs", "xuanshi", "--plan", ...args], {
      cwd: repo, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const full = plan();
  assert.match(full, /tests\/xuanshi-figures-biography\.test\.tsx/);
  assert.match(full, /tests\/xuanshi-stories-status-parity\.test\.tsx/);
  const focused = plan("--focus", "biography");
  assert.match(focused, /tests\/xuanshi-figures-biography\.test\.tsx/);
  assert.doesNotMatch(focused, /tests\/xuanshi-stories-status-parity\.test\.tsx/);
});

test("focus narrows a technique plan without silently running an unrelated group", () => {
  const run = (args) => spawnSync(process.execPath, ["scripts/test-technique.mjs", ...args], { cwd: repo, encoding: "utf8" });
  const ai = run(["--tech", "ai", "--focus", "chat", "--plan"]);
  assert.equal(ai.status, 0, ai.stderr);
  assert.match(ai.stdout, /tests\/ai-chat-/);
  assert.doesNotMatch(ai.stdout, /tests\/ai-automatic-ziwei/);
  const direction = run(["--tech", "direction", "--focus", "solararc", "--related", "--plan"]);
  assert.equal(direction.status, 0, direction.stderr);
  assert.match(direction.stdout, /tests\/direction-solararc/);
  assert.doesNotMatch(direction.stdout, /src\/direction\/AstroMichonPanel\.tsx/);
  const merged = run(["--tech", "shell", "--focus", "theme-first-paint", "--plan"]);
  assert.equal(merged.status, 0, merged.stderr);
  assert.match(merged.stdout, /tests\/design-theme-contracts\.test\.tsx/);
  const missing = run(["--tech", "ai", "--focus", "no-such-focus-98765", "--plan"]);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /没有匹配/);
  const bad = run(["--tech", "ai", "--focus"]);
  assert.notEqual(bad.status, 0);
  assert.notEqual(run(["--tech", ",", "--plan"]).status, 0);
  assert.notEqual(run(["--tech", "ai", "--changed", "--plan"]).status, 0);
});

test("renamed sources and changed assets fall back to the full suite", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "horosa-tech-selector-")));
  assert.equal(dirname(root), realpathSync(tmpdir()));
  assert.ok(basename(root).startsWith("horosa-tech-selector-"));
  const run = (command, args) => {
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  try {
    mkdirSync(join(root, "scripts"), { recursive: true });
    mkdirSync(join(root, "web", "src", "direction"), { recursive: true });
    mkdirSync(join(root, "web", "tests"), { recursive: true });
    mkdirSync(join(root, "pc-ui"), { recursive: true });
    copySelector(root);
    writeFileSync(join(root, "web", "src", "direction", "old.ts"), "export const value = 1;\n");
    writeFileSync(join(root, "web", "src", "direction", "theme.css"), ".old {}\n");
    writeFileSync(join(root, "web", "tests", "setup.ts"), "export const setup = 1;\n");
    writeFileSync(join(root, "web", "tests", "direction.test.ts"), "export const expected = 1;\n");
    writeFileSync(join(root, "web", "vitest.runtime.ts"), "export const workers = 8;\n");
    mkdirSync(join(root, "web", "public"));
    writeFileSync(join(root, "web", "public", "example.json"), '{"value":1}\n');
    writeFileSync(join(root, "pc-ui", "widget.ts"), "export const widget = 1;\n");
    writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    run("git", ["init", "-q"]);
    run("git", ["add", "web", "pc-ui/widget.ts", "pnpm-lock.yaml"]);
    run("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", `core.hooksPath=${join(root, "no-hooks")}`, "commit", "-qm", "fixture"]);
    run("git", ["mv", "web/src/direction/old.ts", "web/src/direction/new.ts"]);
    const plan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"]);
    assert.match(plan, /已删除的源文件或测试文件无法通过 import 图反查/);
    assert.match(plan, /全量运行：vitest run/);
    run("git", ["mv", "web/src/direction/new.ts", "web/src/direction/old.ts"]);
    writeFileSync(join(root, "web", "src", "direction", "theme.css"), ".changed {}\n");
    const assetPlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"]);
    assert.match(assetPlan, /资源、测试资料或配置有改动/);
    assert.match(assetPlan, /全量运行：vitest run/);
    writeFileSync(join(root, "web", "src", "direction", "theme.css"), ".old {}\n");
    for (const [file, changed, original] of [
      ["web/tests/setup.ts", "export const setup = 2;\n", "export const setup = 1;\n"],
      ["web/vitest.runtime.ts", "export const workers = 12;\n", "export const workers = 8;\n"],
      ["web/public/example.json", '{"value":2}\n', '{"value":1}\n'],
      ["pnpm-lock.yaml", "lockfileVersion: 10\n", "lockfileVersion: 9\n"],
    ]) {
      writeFileSync(join(root, file), changed);
      const sharedPlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"]);
      assert.match(sharedPlan, /全量运行：vitest run/, `${file} affects the shared test environment`);
      writeFileSync(join(root, file), original);
    }
    writeFileSync(join(root, "web", "tests", "direction.test.ts"), "export const expected = 2;\n");
    const testPlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"]);
    assert.match(testPlan, /直接运行：1 个文件/);
    assert.match(testPlan, /tests\/direction\.test\.ts/);
    const relatedPlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--related", "--plan"]);
    assert.match(relatedPlan, /related（import 图）/);
    writeFileSync(join(root, "web", "tests", "direction.test.ts"), "export const expected = 1;\n");
    run("git", ["rm", "-q", "pc-ui/widget.ts"]);
    const retiredPlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"]);
    assert.match(retiredPlan, /没有 web\/src、web\/tests 下的改动/);
    assert.doesNotMatch(retiredPlan, /全量运行：vitest run/);
    run("git", ["restore", "--staged", "--worktree", "pc-ui/widget.ts"]);
    writeFileSync(join(root, "web", "src", "direction", "old.ts"), "export const value = 2;\n");
    run("git", ["add", "web/src/direction/old.ts"]);
    run("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", "-c", `core.hooksPath=${join(root, "no-hooks")}`, "commit", "-qm", "change"]);
    const baselinePlan = run(process.execPath, ["scripts/test-technique.mjs", "--changed", "--base", "HEAD~1", "--plan"]);
    assert.match(baselinePlan, /src\/direction\/old\.ts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("changed plan finds untracked sources when unrelated paths exceed 1 MiB", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "horosa-tech-inventory-")));
  assert.equal(dirname(root), realpathSync(tmpdir()));
  assert.ok(basename(root).startsWith("horosa-tech-inventory-"));
  try {
    const git = (...args) => {
      const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
    };
    copySelector(root);
    git("init", "-q");
    git("-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false",
      "-c", `core.hooksPath=${join(root, "no-hooks")}`, "commit", "--allow-empty", "-qm", "fixture");

    const directory = join("inventory", "目录".repeat(20), "目录".repeat(20));
    const filePrefix = "资料".repeat(35);
    const count = 2400;
    assert.ok(Buffer.byteLength(`${directory}/${filePrefix}0000.txt\0`) * count > 1024 ** 2);
    mkdirSync(join(root, directory), { recursive: true });
    for (let index = 0; index < count; index++) {
      const name = `${filePrefix}${String(index).padStart(4, "0")}.txt`;
      writeFileSync(join(root, directory, name), "");
    }
    mkdirSync(join(root, "web", "src"), { recursive: true });
    writeFileSync(join(root, "web", "src", "未跟踪 文件.ts"), "export {};\n");

    const result = spawnSync(process.execPath, ["scripts/test-technique.mjs", "--changed", "--plan"], {
      cwd: root, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /src\/未跟踪 文件\.ts/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
