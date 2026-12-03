import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: { allow: [".."] },
    // 数据来自本地服务：在仓库根目录 npm run gen -- serve
    // 服务开在别的端口时用 VIEWER_API 指过去
    proxy: { "/api": process.env.VIEWER_API ?? "http://127.0.0.1:8830" },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
      // 页面和本地服务之间的接口，两边共用这一份
      "@api": resolve(import.meta.dirname, "../forward/api.ts"),
    },
  },
})
