import type { NextRequest } from "next/server";
import {
  buildFullResumePayload,
  FULL_RESUME_BRIEF_MAX,
} from "@/lib/ai/fullResume";
import { handleAiStream, RequestError } from "@/lib/ai/streamRoute";
import {
  AI_LANGUAGES,
  AI_TONES,
  type AiFullResumeRequest,
} from "@/lib/ai/types";

export const maxDuration = 60;

const LIMITS = {
  jd: 4000,
  role: 80,
  years: 20,
} as const;

export function POST(request: NextRequest) {
  return handleAiStream<AiFullResumeRequest>(request, {
    tag: "full",
    parse: parseFullResumeRequest,
    payload: buildFullResumePayload,
  });
}

function parseFullResumeRequest(body: unknown): AiFullResumeRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RequestError(400, "invalid_request", "请求格式错误");
  }

  const input = body as Record<string, unknown>;

  const brief = readString(input.brief).trim();
  if (!brief) {
    throw new RequestError(400, "invalid_request", "请先填写个人经历自述");
  }
  if (brief.length > FULL_RESUME_BRIEF_MAX) {
    throw new RequestError(
      400,
      "invalid_request",
      `个人经历自述最多 ${FULL_RESUME_BRIEF_MAX} 字`,
    );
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

  const tone = input.tone ?? "professional";
  if (
    typeof tone !== "string" ||
    !(AI_TONES as readonly string[]).includes(tone)
  ) {
    throw new RequestError(400, "invalid_request", "tone 无效");
  }

  const language = input.language ?? "zh";
  if (
    typeof language !== "string" ||
    !(AI_LANGUAGES as readonly string[]).includes(language)
  ) {
    throw new RequestError(400, "invalid_request", "language 无效");
  }

  return {
    brief,
    role,
    years,
    jd: jd || undefined,
    tone: tone as AiFullResumeRequest["tone"],
    language: language as AiFullResumeRequest["language"],
  };
}

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}
