import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig(({ isSsrBuild }) => ({
  base: "/",
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("../web/src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@base-ui/react", "class-variance-authority", "clsx", "tailwind-merge", "lucide-react"],
  },
  publicDir: isSsrBuild ? false : "public",
  build: {
    target: "es2020",
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: isSsrBuild
        ? {
            entryFileNames: "entry-server.js",
            chunkFileNames: "chunks/[name]-[hash].js",
            assetFileNames: "assets/[name][extname]",
          }
        : {
            entryFileNames: "assets/[hash].js",
            chunkFileNames: "assets/[hash].js",
            assetFileNames: "assets/[hash][extname]",
          },
    },
  },
}));
