// frontend/vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // In development the browser calls /api on the Vite server (port 5173),
    // and Vite forwards it to Express (port 5000). Same origin = the login
    // cookie works without any CORS tricks.
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
