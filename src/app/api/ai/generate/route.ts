import type { NextRequest } from "next/server";
import { buildChatPayload } from "@/lib/ai/prompt";
import { handleAiStream, RequestError } from "@/lib/ai/streamRoute";
import {
  AI_LANGUAGES,
  AI_MODES,
  AI_SECTIONS,
  AI_TONES,
  type AiGenerateRequest,
} from "@/lib/ai/types";

export const maxDuration = 60;

const LIMITS = {
  keywords: 2000,
  current: 4000,
  jd: 4000,
  role: 80,
  years: 20,
} as const;

export function POST(request: NextRequest) {
  return handleAiStream<AiGenerateRequest>(request, {
    tag: "generate",
    parse: parseGenerateRequest,
    payload: buildChatPayload,
    logFields: (input) => ({ section: input.section }),
  });
}

function parseGenerateRequest(body: unknown): AiGenerateRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "invalid_request", "请求格式错误");
  }

  const input = body as Record<string, unknown>;

  if (!isOneOf(input.section, AI_SECTIONS)) {
    throw new RequestError(400, "invalid_request", "section 无效");
  }

  const mode = input.mode ?? "draft";
  if (!isOneOf(mode, AI_MODES)) {
    throw new RequestError(400, "invalid_request", "mode 无效");
  }

  const tone = input.tone ?? "professional";
  if (!isOneOf(tone, AI_TONES)) {
    throw new RequestError(400, "invalid_request", "tone 无效");
  }

  const keywords = readString(input.keywords).trim();
  if (keywords.length > LIMITS.keywords) {
    throw new RequestError(400, "invalid_request", "关键词最多 2000 字");
  }

  const current = readString(input.current).trim();
  if (current.length > LIMITS.current) {
    throw new RequestError(400, "invalid_request", "现有内容最多 4000 字");
  }

  // 优化模式可以只给现有内容；新写模式仍需关键词素材。
  if (!keywords && !(mode === "polish" && current)) {
    throw new RequestError(400, "invalid_request", "请填写关键词或成果");
  }

  const jd = readString(input.jd).trim();
  if (jd.length > LIMITS.jd) {
    throw new RequestError(400, "invalid_request", "参考 JD 最多 4000 字");
  }

  const role = readString(input.role).trim();
  if (role.length > LIMITS.role) {
    throw new RequestError(400, "invalid_request", "目标岗位最多 80 字");
  }

  const years = readString(input.years).trim();
  if (years.length > LIMITS.years) {
    throw new RequestError(400, "invalid_request", "工作年限最多 20 字");
  }

  const language = input.language ?? "zh";
  if (!isOneOf(language, AI_LANGUAGES)) {
    throw new RequestError(400, "invalid_request", "language 无效");
  }

  return {
    section: input.section,
    mode,
    tone,
    role,
    years,
    keywords,
    current: current || undefined,
    jd: jd || undefined,
    language,
  };
}

function isOneOf<T extends string>(
  value: unknown,
  options: readonly T[],
): value is T {
  return (
    typeof value === "string" && (options as readonly string[]).includes(value)
  );
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}
