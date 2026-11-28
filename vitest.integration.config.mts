// Integration tests against a disposable PostgreSQL (TEST_DATABASE_URL); never point at shared databases.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.int.test.ts"],
    globalSetup: ["./test/integration-setup.ts"],
    fileParallelism: false,
  },
});
