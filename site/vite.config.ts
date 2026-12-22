import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig(({ isSsrBuild }) => ({
  base: "/",
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
      routesDirectory: "./src/site-routes",
      generatedRouteTree: "./src/routeTree.gen.ts",
      routeFileIgnorePrefix: "-",
      quoteStyle: "double",
    }),
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("../web/src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@base-ui/react", "class-variance-authority", "clsx", "tailwind-merge", "lucide-react"],
  },
  publicDir: isSsrBuild ? false : "public",
  build: {
    target: ["chrome121", "edge121", "firefox128", "safari17.4"],
    sourcemap: false,
    minify: "oxc",
    // 开启 CSS 代码拆分：将首屏后异步加载的字体表与首屏关键样式彻底分离。
    cssCodeSplit: !isSsrBuild,
    rolldownOptions: {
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
