// 見本（React）のビルド。出力は public/assets/demo/（build.mjs が dist/ に写す）。ファイル名は固定。
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
  root: here,
  plugins: [react()],
  build: {
    outDir: fileURLToPath(new URL("../public/assets/demo/", import.meta.url)),
    emptyOutDir: true,
    rollupOptions: { input: here + "src/main.tsx", output: { entryFileNames: "demo.js", assetFileNames: "demo.[ext]", chunkFileNames: "chunk-[hash].js" } },
    cssCodeSplit: false,
  },
});
