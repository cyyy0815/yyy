<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## 发布流程（每次推送后必做）

本项目仓库在 GitHub `cyyy0815/yyy`；部署不绑定单一平台，支持 Docker / 自建 Node / Cloudflare Tunnel 临时演示 / Vercel，详见 `docs/DEPLOY.md`。Vercel 地址 <https://yyy-sandy.vercel.app/> 在部分网络不可达。

- `git push origin main` 只是第一步。推送后必须按当前使用的部署方式完成部署（或确认平台已构建），并验证线上已经包含本次改动，不能只 push 就结束。
- 页面 `<head>` 里有 `<meta name="build-sha" content="...">`；`npm run build` 会读取 `BUILD_SHA` / 平台注入的 commit，本地取 git HEAD（有未提交改动时带 `-dirty`），无 git 时为 `dev`。用无头浏览器或无痕窗口打开生产地址，读取这个 meta，和 `git log -1 --format=%h` 对比即可确认线上版本（本地 dirty 构建会带 `-dirty`，不能与提交号等同）。
- 临时公网演示：`npm run build && npm start` 后另开终端 `npm run tunnel`（Cloudflare Quick Tunnel，无需账号），输出的 `https://*.trycloudflare.com` 同时写入 `.tools/tunnel-url.txt`；进程退出即失效。
- 验证时带上随机 query 或使用无痕窗口，避免 CDN / Service Worker 缓存造成误判。
- 若 3–5 分钟后线上仍是旧版本：先看部署平台的构建日志 / 是否触发构建；没有新部署则检查集成或手动触发。
- 浏览器侧残留旧版通常是 Service Worker / Cache Storage：只清 Service Worker 与 Cache Storage，不要点 Clear site data（会删 localStorage 里的简历）。

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
