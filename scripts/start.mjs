import { spawn } from "node:child_process";
import { cpSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

/**
 * 生产启动器：运行 next.config 的 output: "standalone" 产物。
 * `next start` 在 standalone 模式下不被支持，所以这里：
 * 1) 把 public 与 .next/static 同步进 .next/standalone
 * 2) 加载 .env.local / .env.production / .env（已存在的环境变量优先）
 * 3) 启动 node .next/standalone/server.js，支持 `-p/--port`、`-H/--hostname`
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

// standalone 产物默认不带静态资源，启动前补齐，保证 `npm start` 开箱可用。
try {
  const staticSource = path.join(root, ".next", "static");
  if (existsSync(staticSource)) {
    cpSync(staticSource, path.join(standaloneDir, ".next", "static"), {
      recursive: true,
      force: true,
    });
  }
  const publicSource = path.join(root, "public");
  if (existsSync(publicSource)) {
    cpSync(publicSource, path.join(standaloneDir, "public"), {
      recursive: true,
      force: true,
    });
  }
} catch (error) {
  console.error(`同步静态资源到 standalone 失败：${error.message}`);
  process.exit(1);
}

const child = spawn(process.execPath, [serverEntry], {
  cwd: standaloneDir,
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
