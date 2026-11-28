import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs", "test/**/*.test.ts"],
    // Database integration tests run separately (npm run test:integration).
    exclude: ["**/*.int.test.ts", "**/node_modules/**"],
  },
});
