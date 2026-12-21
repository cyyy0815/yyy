import type { NextRequest } from "next/server";
import { getAiConfig } from "./config";
import {
  createUpstreamSignal,
  isTimeout,
  openUpstream,
  parseSseStream,
  UpstreamError,
} from "./deepseek";
import {
  clientIp,
  isSameOriginRequest,
  jsonError,
  readJsonBody,
  sse,
  takeRateLimit,
} from "./http";
import type { AiErrorCode, AiUsage } from "./types";

/**
 * 流式 AI 接口的公共处理：
 * 读取 Key → 同源校验 → 限额读取请求体 → 参数解析 → 限流 → 打开上游 → 转发 SSE。
 * 各路由只负责自己的参数校验与提示词构造，错误码、日志格式与截断处理保持一致。
 */

export class RequestError extends Error {
  status: number;
  code: AiErrorCode;

  constructor(status: number, code: AiErrorCode, message: string) {
    super(message);
    this.name = "RequestError";
    this.status = status;
    this.code = code;
  }
}

type StreamRouteConfig<T> = {
  /** 日志标签，例如 "generate" / "full"。 */
  tag: string;
  /** 把已解析的 JSON 收敛成请求类型；不合法时抛 RequestError。 */
  parse: (body: unknown) => T;
  /** 构造发给上游的请求体。 */
  payload: (model: string, input: T) => unknown;
  /** 追加到服务端日志的字段；不要包含用户输入或生成内容。 */
  logFields?: (input: T) => Record<string, unknown>;
};

export async function handleAiStream<T>(
  request: NextRequest,
  config: StreamRouteConfig<T>,
): Promise<Response> {
  const aiConfig = getAiConfig();
  if (!aiConfig.apiKey) {
    return jsonError(503, "missing_api_key", "未配置 DEEPSEEK_API_KEY");
  }

  if (!isSameOriginRequest(request)) {
    return jsonError(403, "forbidden", "请求来源不受信任");
  }

  const body = await readJsonBody(request);
  if (!body.ok) {
    return body.error === "too_large"
      ? jsonError(413, "payload_too_large", "请求内容过大")
      : jsonError(400, "invalid_request", "无法读取请求内容");
  }

  let input: T;
  try {
    input = config.parse(JSON.parse(body.text));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return jsonError(400, "invalid_request", "请求格式错误");
    }
    if (error instanceof RequestError) {
      return jsonError(error.status, error.code, error.message);
    }
    throw error;
  }

  if (!(await takeRateLimit(clientIp(request), config.tag))) {
    return jsonError(429, "rate_limited", "请求过于频繁，请稍后再试");
  }

  const signal = createUpstreamSignal(request.signal);
  const startedAt = Date.now();

  let upstream: Response;
  try {
    upstream = await openUpstream(
      aiConfig,
      config.payload(aiConfig.model, input),
      signal,
    );
  } catch (error) {
    if (isTimeout(signal)) {
      return jsonError(504, "timeout", "AI 服务响应超时，请重试");
    }
    if (error instanceof UpstreamError) {
      if (error.status === 429) {
        return jsonError(429, "rate_limited", "AI 服务繁忙，请稍后再试");
      }
      return jsonError(502, "upstream_error", "AI 服务暂时不可用，请稍后再试");
    }
    return jsonError(502, "upstream_error", "无法连接 AI 服务，请稍后再试");
  }

  const logFields = config.logFields ? config.logFields(input) : {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let usage: AiUsage | undefined;
      let failed = false;
      let truncated = false;

      try {
        for await (const event of parseSseStream(upstream.body, signal)) {
          if (event.type === "text") {
            controller.enqueue(sse("delta", { text: event.text }));
          } else if (event.type === "truncated") {
            truncated = true;
          } else {
            usage = event.usage;
          }
        }
        if (truncated) {
          failed = true;
          controller.enqueue(
            sse("error", {
              code: "upstream_error",
              message: "生成内容过长被截断，请精简素材或重试",
            }),
          );
        } else {
          controller.enqueue(sse("done", usage ? { usage } : {}));
        }
      } catch {
        failed = true;
        const timedOut = isTimeout(signal);
        try {
          controller.enqueue(
            sse("error", {
              code: timedOut ? "timeout" : "upstream_error",
              message: timedOut ? "生成超时，请重试" : "生成中断，请重试",
            }),
          );
        } catch {
          // 客户端已断开，忽略。
        }
      } finally {
        try {
          controller.close();
        } catch {
          // 已关闭。
        }
        console.log(
          `[ai] ${config.tag}`,
          JSON.stringify({
            ...logFields,
            status: failed ? 502 : 200,
            truncated,
            ms: Date.now() - startedAt,
            prompt_tokens: usage?.prompt_tokens ?? 0,
            completion_tokens: usage?.completion_tokens ?? 0,
          }),
        );
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
