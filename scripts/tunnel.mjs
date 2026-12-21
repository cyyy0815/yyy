import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * 无需账号的临时公网演示：Cloudflare Quick Tunnel。
 * 先启动生产服务（npm run build && npm start），再运行 npm run tunnel。
 * 地址形如 https://xxxx.trycloudflare.com，进程退出后失效。
 */
const target = process.env.TUNNEL_TARGET || "http://localhost:3000";

const candidates = [
  process.env.CLOUDFLARED_PATH,
  path.join(
    process.cwd(),
    ".tools",
    process.platform === "win32" ? "cloudflared.exe" : "cloudflared",
  ),
  "cloudflared",
].filter(Boolean);

const bin = candidates.find(
  (candidate) => candidate === "cloudflared" || existsSync(candidate),
);
if (!bin) {
  console.error(
    "未找到 cloudflared。请安装 cloudflared，或用 CLOUDFLARED_PATH 指定可执行文件。",
  );
  process.exit(1);
}

console.log(`[tunnel] ${target} → Cloudflare Quick Tunnel`);
const protocol = process.env.TUNNEL_PROTOCOL || "http2";
const child = spawn(
  bin,
  ["tunnel", "--url", target, "--no-autoupdate", "--protocol", protocol],
  { stdio: ["ignore", "pipe", "pipe"] },
);

let publicUrl = "";
const handle = (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);
  const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  if (match && !publicUrl) {
    publicUrl = match[0];
    console.log(`\n[tunnel] 公开演示地址：${publicUrl}\n`);
    try {
      mkdirSync(path.join(process.cwd(), ".tools"), { recursive: true });
      writeFileSync(
        path.join(process.cwd(), ".tools", "tunnel-url.txt"),
        `${publicUrl}\n`,
      );
    } catch {
      // 记录失败不影响隧道本身
    }
  }
};
child.stdout.on("data", handle);
child.stderr.on("data", handle);

child.on("error", (error) => {
  console.error(`[tunnel] 启动失败：${error.message}`);
  process.exit(1);
});
child.on("exit", (code) => {
  console.error(`[tunnel] cloudflared 已退出（code=${code}）`);
  process.exit(code ?? 1);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
