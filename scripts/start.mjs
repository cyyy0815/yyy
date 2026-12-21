import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import process from "node:process";

/**
 * 生产启动器：运行 next.config 的 output: "standalone" 产物。
 * `next start` 在 standalone 模式下不被支持，所以这里：
 * 1) 把 .next/standalone + 静态资源复制成一份独立的运行副本（.app-runtime/）
 *    —— 这样别的会话/终端重新 `npm run build` 清空 `.next` 时，正在运行的服务不会退出
 * 2) 加载 .env.local / .env.production / .env（已存在的环境变量优先）
 * 3) 启动副本里的 server.js，支持 `-p/--port`、`-H/--hostname`
 */
const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");
const serverEntry = path.join(standaloneDir, "server.js");

if (!existsSync(serverEntry)) {
  console.error(
    "未找到 .next/standalone/server.js，请先在项目根目录执行 npm run build。",
  );
  process.exit(1);
}

function loadEnvFile(file) {
  const full = path.join(root, file);
  if (!existsSync(full)) return;
  let content = "";
  try {
    content = readFileSync(full, "utf8");
  } catch {
    return;
  }
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = (match[2] ?? "").trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    const key = match[1];
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

// 与 Next 的加载优先级保持一致：已有环境变量 > .env.local > .env.production > .env
for (const file of [".env.local", ".env.production", ".env"]) {
  loadEnvFile(file);
}

function argsValue(args, names) {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    for (const name of names) {
      if (arg === name) return args[index + 1];
      if (arg.startsWith(`${name}=`)) return arg.slice(name.length + 1);
    }
  }
  return undefined;
}

const cliArgs = process.argv.slice(2);
const port = argsValue(cliArgs, ["-p", "--port"]);
if (port) process.env.PORT = port;
const hostname = argsValue(cliArgs, ["-H", "--hostname"]);
if (hostname) process.env.HOSTNAME = hostname;
if (!process.env.PORT) process.env.PORT = "3000";
if (!process.env.HOSTNAME) process.env.HOSTNAME = "0.0.0.0";

// standalone 产物默认不带静态资源，而且直接运行 .next/standalone 会在重新构建时被清掉。
// 启动前复制成独立运行副本，构建与运行互不影响。
const runtimeRoot = path.join(root, ".app-runtime");
const runtimeDir = path.join(runtimeRoot, `run-${Date.now()}-${process.pid}`);
try {
  const staticSource = path.join(root, ".next", "static");
  const publicSource = path.join(root, "public");
  mkdirSync(runtimeRoot, { recursive: true });
  // 清理之前遗留的运行副本：目录名带启动进程 PID，仍存活的进程（例如另一个正在运行的
  // 服务）跳过不删，避免 Linux / macOS 上删掉其他实例正在使用的静态文件。
  for (const name of readdirSync(runtimeRoot)) {
    const match = /^run-\d+-(\d+)$/.exec(name);
    if (!match) continue;
    const pid = Number(match[1]);
    if (!Number.isInteger(pid) || pid === process.pid) continue;
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch (error) {
      alive = error?.code === "EPERM";
    }
    if (alive) continue;
    try {
      rmSync(path.join(runtimeRoot, name), { recursive: true, force: true });
    } catch {
      // Windows 上正在运行的目录删不掉，忽略即可
    }
  }
  cpSync(standaloneDir, runtimeDir, { recursive: true, force: true });
  if (existsSync(staticSource)) {
    cpSync(staticSource, path.join(runtimeDir, ".next", "static"), {
      recursive: true,
      force: true,
    });
  }
  if (existsSync(publicSource)) {
    cpSync(publicSource, path.join(runtimeDir, "public"), {
      recursive: true,
      force: true,
    });
  }
} catch (error) {
  console.error(`创建独立运行副本失败：${error.message}`);
  process.exit(1);
}

const runtimeEntry = path.join(runtimeDir, "server.js");
const child = spawn(process.execPath, [runtimeEntry], {
  cwd: runtimeDir,
  env: process.env,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(`启动 standalone 服务失败：${error.message}`);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  if (signal) {
    process.exit(1);
    return;
  }
  process.exit(code ?? 0);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
