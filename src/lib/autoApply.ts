import {
  applicationStatusLabel,
  safeApplicationUrl,
  type JobApplication,
} from "./applications";
import type { Resume } from "./types";

/**
 * 自动投递协议（页面 ↔ 扩展）与纯函数工具。
 *
 * 页面只负责排队与展示；真正的点击投递、填表与提交在扩展的岗位页内容脚本里完成。
 * 所有来自 window 的消息都当作不可信输入，先校验来源再收敛字段。
 */
export const AUTO_APPLY_PAGE_SOURCE = "resume-workshop";
export const AUTO_APPLY_EXTENSION_SOURCE = "resume-workshop-extension";

export const AUTO_APPLY_STATUSES = [
  "submitted",
  "needs_user",
  "failed",
  "unsupported",
] as const;

export type AutoApplyStatus = (typeof AUTO_APPLY_STATUSES)[number];

export type AutoApplyResult = {
  taskId: string;
  status: AutoApplyStatus;
  message: string;
  filled: string[];
  trace: string[];
  url: string;
};

export type AutoApplyResumeFile = {
  name: string;
  mime: string;
  base64: string;
};

export type AutoApplyTask = {
  taskId: string;
  url: string;
  company: string;
  role: string;
  greeting: string;
  autoSubmit: boolean;
  resumeFile: AutoApplyResumeFile | null;
};

/** 当前扩展声明支持的站点（页面只用于提示；扩展自己也会再次校验）。 */
export const AUTO_APPLY_SUPPORTED_HOSTS = [
  "www.zhipin.com",
  "www.lagou.com",
  "www.liepin.com",
  "www.zhaopin.com",
  "sou.zhaopin.com",
  "we.51job.com",
  "jobs.51job.com",
] as const;

export const AUTO_APPLY_MAX_FILE_BYTES = 4 * 1024 * 1024;
export const AUTO_APPLY_TIMEOUT_MS = 90_000;
export const AUTO_APPLY_DELAY_DEFAULT_SECONDS = 3;
export const AUTO_APPLY_DELAY_MAX_SECONDS = 30;
const GREETING_MAX_CHARS = 500;

const STATUS_LABELS: Record<AutoApplyStatus, string> = {
  submitted: "已投递",
  needs_user: "需人工处理",
  failed: "失败",
  unsupported: "未适配",
};

export function autoApplyStatusLabel(status: AutoApplyStatus): string {
  return STATUS_LABELS[status] ?? "失败";
}

export function canAutoApply(application: JobApplication): {
  ok: boolean;
  reason: string;
} {
  if (application.status !== "wishlist") {
    return {
      ok: false,
      reason: `这条投递记录已经是「${applicationStatusLabel(application.status)}」，避免重复投递；如需重新投递，请先在投递看板把状态改回「想投」`,
    };
  }
  if (!safeApplicationUrl(application.applyUrl)) {
    return { ok: false, reason: "岗位链接缺失，请在投递记录的「编辑」里补上" };
  }
  return { ok: true, reason: "" };
}

/** 求职信优先；没有求职信时给一条不超过 500 字的默认打招呼语。 */
export function buildGreeting(
  application: Pick<JobApplication, "role" | "coverLetter">,
  resume: Pick<Resume, "basic" | "intent">,
): string {
  const cover = application.coverLetter.replace(/\s+/g, " ").trim();
  if (cover) return cover.slice(0, GREETING_MAX_CHARS);

  const name = resume.basic?.name?.trim() || "";
  const headline =
    resume.basic?.headline?.trim() || resume.intent?.targetRole?.trim() || "";
  const role = application.role.trim() || resume.intent?.targetRole?.trim() || "目标岗位";
  const intro = name
    ? `您好，我是${name}${headline ? `，${headline}` : ""}。`
    : "您好，";
  return `${intro}看到贵公司的「${role}」岗位很感兴趣，希望能进一步沟通，谢谢！`.slice(
    0,
    GREETING_MAX_CHARS,
  );
}

type PageToExtensionMessage =
  | { source: typeof AUTO_APPLY_PAGE_SOURCE; type: "ping" }
  | {
      source: typeof AUTO_APPLY_PAGE_SOURCE;
      type: "auto-apply-run";
      task: AutoApplyTask;
    };

export function buildAutoApplyRunMessage(task: AutoApplyTask): PageToExtensionMessage {
  return { source: AUTO_APPLY_PAGE_SOURCE, type: "auto-apply-run", task };
}

function asText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** 收敛扩展回传的结果；字段不合法或状态未知时返回 null。 */
export function parseAutoApplyResult(payload: unknown): AutoApplyResult | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const data = payload as Record<string, unknown>;
  const status = data.status;
  if (
    typeof status !== "string" ||
    !AUTO_APPLY_STATUSES.includes(status as AutoApplyStatus)
  ) {
    return null;
  }
  const taskId = asText(data.taskId, 120);
  if (!taskId) return null;
  const rawFilled = Array.isArray(data.filled) ? data.filled : [];
  const rawTrace = Array.isArray(data.trace) ? data.trace : [];
  return {
    taskId,
    status: status as AutoApplyStatus,
    message: asText(data.message, 500),
    filled: rawFilled
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 20),
    trace: rawTrace
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 30),
    url: safeApplicationUrl(data.url),
  };
}

/** 把选中的简历附件转成可经 postMessage 传给扩展的 base64。 */
export function fileToAutoApplyAttachment(file: File): Promise<
  { ok: true; file: AutoApplyResumeFile } | { ok: false; error: string }
> {
  return new Promise((resolve) => {
    const lower = file.name.toLowerCase();
    if (!/\.(pdf|doc|docx)$/.test(lower)) {
      resolve({ ok: false, error: "简历附件只支持 PDF / Word（.pdf / .doc / .docx）" });
      return;
    }
    if (file.size <= 0) {
      resolve({ ok: false, error: "附件是空文件" });
      return;
    }
    if (file.size > AUTO_APPLY_MAX_FILE_BYTES) {
      resolve({ ok: false, error: "附件超过 4MB，压缩后再试" });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: "读取附件失败，请重试" });
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.slice(result.indexOf(",") + 1) : "";
      if (!base64) {
        resolve({ ok: false, error: "读取附件失败，请重试" });
        return;
      }
      resolve({
        ok: true,
        file: {
          name: file.name.slice(0, 120),
          mime: file.type || "application/octet-stream",
          base64,
        },
      });
    };
    reader.readAsDataURL(file);
  });
}
