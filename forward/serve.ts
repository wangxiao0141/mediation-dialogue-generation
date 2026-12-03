/**
 * 看对话的页面的本地服务：npm run gen -- serve [--root rewrites] [--port 8830]，只听 127.0.0.1。
 * 页面是 viewer/（React、Vite），这里发的是它构建好的 viewer/dist；数据每次请求现读案子目录，所以生成着的案子刷新就能看到新写好的一场。
 * 接口和数据的形状在 api.ts，和页面共用一份：
 *   GET /api/cases          root 下每个案子的状态（caseStatus）
 *   GET /api/cases/<名字>    一个案子的全部内容和各步跑过的调用（caseData）
 *   GET /api/records/<id>   一条调用记录：系统提示词、用户消息、输出结构、交回的结果（recordView，id 写前几位就行）
 * 改页面时另开 cd viewer && npm run dev（127.0.0.1:8832，/api 转到这里），改完 npm run build。
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { basename, extname, join, normalize, resolve } from "node:path";
import { caseData, caseStatus, listCases, recordView } from "./commands.js";
import { ROOT } from "./scene.js";

const DIST = join(ROOT, "viewer", "dist");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".map": "application/json" };

export function serve(root: string, port: number): Promise<void> {
  const server = createServer((req, res) => {
    const send = (status: number, type: string, body: string | Buffer, cache = "no-store") => {
      res.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": cache });
      res.end(body);
    };
    const json = (data: unknown) => send(200, "application/json", JSON.stringify(data));
    try {
      const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
      if (path === "/api/cases") return json(listCases(root).map((f) => caseStatus(f)));
      const m = path.match(/^\/api\/cases\/([^/]+)$/);
      if (m) {
        const folder = listCases(root).find((f) => basename(f) === m[1]);
        return folder ? json(caseData(folder)) : send(404, "application/json", JSON.stringify({ error: `没有这个案子：${m[1]}` }));
      }
      const r = path.match(/^\/api\/records\/([^/]+)$/);
      if (r) {
        const record = recordView(r[1]);
        return record ? json(record) : send(404, "application/json", JSON.stringify({ error: `没有这条调用记录：${r[1]}` }));
      }
      if (path.startsWith("/api/")) return send(404, "application/json", JSON.stringify({ error: "没有这个地址" }));
      // 别的都是页面的文件；带指纹的资源（assets/）可以一直缓存
      if (!existsSync(join(DIST, "index.html"))) return send(503, "text/plain", "页面还没构建：cd viewer && npm install && npm run build");
      const file = normalize(join(DIST, path));
      const found = file.startsWith(DIST) && existsSync(file) && statSync(file).isFile() ? file : join(DIST, "index.html");
      send(200, TYPES[extname(found)] ?? "application/octet-stream", readFileSync(found), found.includes(`${join(DIST, "assets")}`) ? "public, max-age=31536000, immutable" : "no-store");
    } catch (error) {
      send(500, "application/json", JSON.stringify({ error: error instanceof Error ? error.message : String(error) }));
    }
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => {
    console.log(`看对话：http://127.0.0.1:${port}/  （案子目录 ${resolve(root)}，Ctrl+C 停）`);
    done();
  }));
}
