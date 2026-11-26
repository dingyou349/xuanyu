import { describe, expect, it } from "vitest";
import { resolveAiDatabaseConfig } from "../src/ai/database.js";

describe("AI PostgreSQL connection settings", () => {
  it("keeps local credentials separate and requires all database settings", () => {
    expect(resolveAiDatabaseConfig({})).toBeNull();
    expect(() => resolveAiDatabaseConfig({ HOROSA_AI_DATABASE_URL: "postgresql://127.0.0.1:55432/horosa_ai" })).toThrow();
    const result = resolveAiDatabaseConfig({ HOROSA_AI_DATABASE_URL: "postgresql://127.0.0.1:55432/horosa_ai",
      HOROSA_AI_DATABASE_USER: "fixture", HOROSA_AI_DATABASE_PASSWORD: "fixture-secret" });
    expect(result).toMatchObject({ host: "127.0.0.1", port: 55432, database: "horosa_ai", user: "fixture", ssl: false });
  });
  it("enforces verified TLS for remote databases and rejects credentials embedded in URLs", () => {
    const env = { HOROSA_AI_DATABASE_URL: "postgresql://db.example.test/chat", HOROSA_AI_DATABASE_USER: "fixture",
      HOROSA_AI_DATABASE_PASSWORD: "fixture-secret" };
    expect(resolveAiDatabaseConfig(env)?.ssl).toEqual({ rejectUnauthorized: true });
    expect(() => resolveAiDatabaseConfig({ ...env, HOROSA_AI_DATABASE_URL: "postgresql://fixture:secret@db.example.test/chat" })).toThrow();
    expect(() => resolveAiDatabaseConfig({ ...env, HOROSA_AI_DATABASE_URL: "postgresql://db.example.test/chat?sslmode=disable" })).toThrow();
  });
  it("accepts only explicit verify-full JDBC compatibility without weakening local TLS", () => {
    const env = { HOROSA_AI_DATABASE_URL: "postgresql://db.example.test/chat?sslmode=verify-full", HOROSA_AI_DATABASE_USER: "fixture",
      HOROSA_AI_DATABASE_PASSWORD: "fixture-secret" };
    expect(resolveAiDatabaseConfig(env)?.ssl).toEqual({ rejectUnauthorized: true });
    expect(resolveAiDatabaseConfig({ ...env, HOROSA_AI_DATABASE_URL: "postgresql://127.0.0.1/chat?sslmode=verify-full" })?.ssl)
      .toEqual({ rejectUnauthorized: true });
    for (const url of ["postgresql://db.example.test/chat?sslmode=require", "postgresql://db.example.test/chat?sslmode=verify-full&sslmode=disable",
      "postgresql://db.example.test/chat?sslmode=verify-full&host=other.example"]) {
      expect(() => resolveAiDatabaseConfig({ ...env, HOROSA_AI_DATABASE_URL: url })).toThrow();
    }
  });
});
