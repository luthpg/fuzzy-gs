import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["src/**/*.ts"],
      exclude: ["src/wasm-binary.ts", "src/env.d.ts"],
    },
  },
});
