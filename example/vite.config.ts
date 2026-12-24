import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react({ jsxImportSource: "ctrl-state" })],
  optimizeDeps: {
    exclude: ["ctrl-state"],
  },
  resolve: {
    dedupe: ["react", "react-dom"],
  },
});
