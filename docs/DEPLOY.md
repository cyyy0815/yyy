# 部署与在线演示

本应用是「本地优先」的：简历与投递记录只存在访问者自己的浏览器里，服务端只提供页面和 AI 代理接口。
AI 路由需要 Node.js 运行时，因此**不能用纯静态导出**（GitHub Pages、对象存储静态网站等会丢失 AI 能力）。
部署时要保密的只有 `DEEPSEEK_API_KEY`，它只存在于服务端环境变量中。

## 环境变量

| 变量 | 必填 | 说明 |
|---|---|---|
| `DEEPSEEK_API_KEY` | 是（AI 功能） | 服务端调用模型用的 Key，**不要**加 `NEXT_PUBLIC_` 前缀 |
| `DEEPSEEK_MODEL` | 否 | 默认 `deepseek-flash` |
| `DEEPSEEK_BASE_URL` | 否 | 默认官方接口地址 |
| `NEXT_PUBLIC_SITE_URL` | 否 | 公网地址，用于 canonical / sitemap / OG 分享图；在**构建时**生效 |
| `TRUSTED_PROXY_HOPS` | 否 | 取自 `X-Forwarded-For` 右侧的可信代理层数，默认 `1`；`CDN + Nginx` 两层填 `2` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | 否 | 配置后 AI 接口限流走 Upstash Redis REST 共享计数，多实例 / Serverless 一致；不配置或请求失败时回退到单进程内存限流 |

`npm run build` 会把构建号写进页面 `<meta name="build-sha">`：

1. 显式设置的 `BUILD_SHA` / `NEXT_PUBLIC_BUILD_SHA`（Docker、CI 使用）
2. 平台注入的 commit（`VERCEL_GIT_COMMIT_SHA` / `GITHUB_SHA`）
3. 本地 `git rev-parse HEAD` 的前 7 位；工作区有未提交改动时追加 `-dirty`，没有 git 时为 `dev`

因此任何平台都可以用「读取 `build-sha` 并和 `git log -1 --format=%h` 对比」确认线上版本，不再依赖 Vercel 专用的变量。
Service Worker 的缓存版本号来自 `NEXT_PUBLIC_BUILD_ID`，同样每次构建自动更新。

## 方式 A：Docker（推荐自托管，不绑定平台）

仓库根目录已提供 `Dockerfile`（多阶段构建 + Next.js standalone 产物），可运行在任何支持 Docker 的服务器或平台（Render、Railway、Fly.io、Koyeb、Zeabur、阿里云 / 腾讯云服务器等）。

```bash
docker build \
  --build-arg BUILD_SHA=$(git rev-parse --short HEAD) \
  --build-arg NEXT_PUBLIC_SITE_URL=https://resume.example.com \
  -t resume-workshop .

docker run -d --name resume-workshop -p 3000:3000 \
  -e DEEPSEEK_API_KEY=sk-xxx \
  resume-workshop
```

- 镜像内运行 `node server.js`（`.next/standalone`），监听 `0.0.0.0:3000`，可用 `-p` 映射到主机端口或由平台注入 `PORT`
- 前面有反向代理时，把 `Host`、`X-Forwarded-For` 原样转发，并关闭代理缓冲（AI 为 SSE 流式）
- 需要持久化时无需挂载卷：简历数据只在浏览器 localStorage
- 健康检查可请求 `/api/ai/status`（配置了 Key 时返回 `configured: true`）

## 方式 B：自有服务器（Node + nginx）

```bash
git clone <repo> && cd <repo>
npm ci
npm run build
DEEPSEEK_API_KEY=sk-xxx npm run start   # 默认 3000 端口
```

前面放 nginx 时，三件事必须做对：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;                 # 同源校验依赖 Host
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;                         # AI 是 SSE 流式，别缓冲
    proxy_read_timeout 300s;
}
```

- 应用取 `X-Forwarded-For` 的**最右一跳**作为客户端 IP，默认只有一层代理；
  多层代理时用 `TRUSTED_PROXY_HOPS` 调整（例如 CDN + nginx 填 2）
- AI 接口有同源校验：`Origin` / `Host` 不一致会返回 403，所以别把页面挂在域名 A、
  却让接口走域名 B
- 限流默认是**单进程内存**实现：多实例部署时每个实例各自计数；配置 `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` 后改用 Upstash Redis REST 共享计数（每个接口、每个 IP 10 次 / 10 分钟）

也可以直接用构建产物启动（不依赖 `next start`）：

```bash
cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/
PORT=3000 DEEPSEEK_API_KEY=sk-xxx node .next/standalone/server.js
```

## 方式 C：临时公网演示（Cloudflare Tunnel，无需账号）

本机启动生产服务后，用仓库自带的隧道脚本得到一个临时 HTTPS 地址，适合评审期间快速演示：

```bash
# 终端 1：项目根目录
npm ci
npm run build
PORT=3000 DEEPSEEK_API_KEY=sk-xxx npm run start

# 终端 2
npm run tunnel            # 默认指向 http://localhost:3000
# 或：TUNNEL_TARGET=http://localhost:3000 npm run tunnel
```

- 需要 `cloudflared`：脚本会优先使用仓库 `.tools/cloudflared.exe`（Windows），
  也可通过 `CLOUDFLARED_PATH` 指定可执行文件，或把 `cloudflared` 装进 `PATH`
- 输出形如 `https://xxxx.trycloudflare.com` 的地址，同时写入 `.tools/tunnel-url.txt`
- 默认使用 `--protocol http2`，在 QUIC/UDP 受限的网络里也能建立连接
- **进程退出后地址即失效**，只用于临时演示；长期部署请用方式 A / B 或其它平台
- 若要分享图 / canonical 使用该域名，先拿到地址后带 `NEXT_PUBLIC_SITE_URL=https://xxxx.trycloudflare.com npm run build` 重新构建

## 方式 D：Vercel

1. 把仓库推到 GitHub（Public，或给评审访问权限）
2. Vercel → New Project → 选中仓库，框架会被识别为 Next.js，无需改构建命令
3. 在 Project Settings → Environment Variables 添加 `DEEPSEEK_API_KEY`（以及可选的 `DEEPSEEK_MODEL`、`DEEPSEEK_BASE_URL`）
4. 部署完成后打开域名，`/api/ai/status` 应返回 `{"configured":true,...}`

> Vercel 会自动处理 HTTPS 与 Host，应用的「同源校验」无需额外配置。
> 部分网络无法访问 `*.vercel.app`，这种情况请换用上面的方式 A / B / C。

## 其它 Node 平台

Render、Railway、Fly.io、Koyeb、Zeabur 等任意支持 Node 的平台都可以：

- 构建命令：`npm ci && npm run build`
- 启动命令：`npm run start`（或 `node .next/standalone/server.js`）
- Node 版本：20+（推荐 24）
- 环境变量：`DEEPSEEK_API_KEY` 必填，其余可选
- 平台注入的 `GITHUB_SHA` / 自填 `BUILD_SHA` 会自动进入 `build-sha`

## 浏览器扩展与自定义域名

`extension/` 的静态内容脚本只覆盖本地地址（`http://localhost` / `http://127.0.0.1`）与 `https://yyy-sandy.vercel.app`。
使用 Docker、自有域名或 Cloudflare Tunnel 部署时，在扩展弹窗「应用地址」填写你的地址并保存，按浏览器提示授权该域名后**刷新简历工坊页面**即可发送岗位与自动投递；扩展会按 `origin` 精确校验来源，并移除旧地址的动态脚本。

自动投递默认**只填写表单、不自动提交**，需要时在确认面板勾选「自动点击提交」；已经标记为「已投 / 面试中 / Offer / 未通过」的记录会被拦截，避免重复投递。

## 部署后自检

```bash
# 1) 确认线上构建号与最新提交一致（带上随机 query 避开缓存）
curl -s "https://你的域名/?v=$(date +%s)" | grep -o '<meta name="build-sha" content="[^"]*"'
git log -1 --format=%h

# 2) 确认 AI 代理已配置 Key（未配置时 configured 为 false，本地功能不受影响）
curl -s "https://你的域名/api/ai/status"
```

若 3–5 分钟后线上仍是旧版本：先看平台构建日志 / 是否触发了构建，再检查浏览器 Service Worker 与 Cache Storage（只清 Service Worker 与 Cache Storage，不要点 Clear site data，否则会删掉 localStorage 里的简历）。

## 演示前准备

1. 打开站点 → 顶栏「**演示场景**」→ 确认，自动载入「小林 + 6 个目标岗位」并切到职位推荐
2. 六个岗位按方向拉开匹配度（前端最高、数据分析中、Java 后端最低），适合讲「为什么这个岗位值得投」
3. 点「准备」→「启动求职 Agent」，前两步本地执行、后两步走模型，适合演示 AI 链路
4. 浏览器扩展的演示需要本地加载 `extension/`，在线演示可不讲这部分（录屏里讲）

## 评审期间保持可用

- 免费额度方案要注意并发与配额；需要访问控制时可加在反向代理层（Basic Auth / 平台访问口令），
  口令写在提交材料里
- 页面本身可离线（PWA），但 AI 功能依赖服务端，断网时只有本地匹配部分可用
