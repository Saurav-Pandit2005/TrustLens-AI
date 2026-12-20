import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve("src") } },
  test: { environment: "jsdom", include: ["e2e/*.e2e.jsx"], testTimeout: 30000, hookTimeout: 30000, fileParallelism: false, css: false },
});
