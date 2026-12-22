import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    target: ["chrome107", "edge107", "firefox104", "safari16"],
    lib: {
      entry: "src/addon.tsx",
      fileName: () => "addon.js",
      cssFileName: "addon",
      formats: ["es"],
    },
    // Provided by the host at runtime.
    rollupOptions: {
      external: ["@tanstack/react-query", "@wealthfolio/ui", "react", "react/jsx-runtime"],
    },
  },
});
