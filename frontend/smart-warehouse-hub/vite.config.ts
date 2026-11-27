import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  // Base path: "/" on Vercel or dev; "/smartwarehouseapp/" for Nginx production build
  base: process.env.VITE_BASE_PATH ?? (process.env.VERCEL ? "/" : mode === "production" ? "/smartwarehouseapp/" : "/"),

  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // Dev proxy: forward /api and /ws to FastAPI
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:8000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
  plugins: [react(), mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));
