import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

function git(args) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

/**
 * 构建号不再依赖 Vercel：
 * - 显式 BUILD_SHA / NEXT_PUBLIC_BUILD_SHA 优先（Docker、CI 使用）
 * - 其次读取平台注入的 commit（Vercel / GitHub）
 * - 本地构建读取 git HEAD，工作区有改动时追加 -dirty
 */
function resolveBuildSha() {
  const explicit = (
    process.env.BUILD_SHA || process.env.NEXT_PUBLIC_BUILD_SHA || ""
  ).trim();
  if (explicit) return explicit;

  const platform = (
    process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || ""
  ).trim();
  if (platform) return platform.slice(0, 7);

  const head = git(["rev-parse", "HEAD"]);
  if (!head) return "dev";
  const dirty = git(["status", "--porcelain"]).length > 0;
  return `${head.slice(0, 7)}${dirty ? "-dirty" : ""}`;
}

const buildSha = resolveBuildSha();
process.env.NEXT_PUBLIC_BUILD_SHA = buildSha;
// Service Worker 版本号：每次构建变化，触发旧缓存清理。
process.env.NEXT_PUBLIC_BUILD_ID = buildSha.slice(0, 12);
console.log(`[build] NEXT_PUBLIC_BUILD_SHA=${buildSha} NEXT_PUBLIC_BUILD_ID=${process.env.NEXT_PUBLIC_BUILD_ID}`);

const result = spawnSync(process.execPath, [nextBin, "build"], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
