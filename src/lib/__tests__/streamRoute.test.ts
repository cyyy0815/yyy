import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAiStream, RequestError } from "../ai/streamRoute";

type TestInput = { value: string };

const config = {
  tag: "test",
  parse: (body: unknown): TestInput => {
    const value =
      body && typeof body === "object"
        ? (body as { value?: unknown }).value
        : undefined;
    if (typeof value !== "string" || !value.trim()) {
      throw new RequestError(400, "invalid_request", "请填写内容");
    }
    return { value };
  },
  payload: (_model: string, input: TestInput) => ({
    model: _model,
    stream: true,
    messages: [{ role: "user", content: input.value }],
  }),
  logFields: () => ({ kind: "test" }),
};

function sseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function request(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/ai/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function readEvents(response: Response) {
  const text = await response.text();
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const event = /event: (.+)/.exec(block)?.[1] ?? "";
      const data = /data: (.+)/.exec(block)?.[1] ?? "";
      return { event, data: JSON.parse(data || "{}") as Record<string, unknown> };
    });
}

describe("handleAiStream", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("未配置 Key 时返回 503", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");
    const response = await handleAiStream(request({ value: "hi" }), config);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "missing_api_key" });
  });

  it("参数不合法时返回 400 与校验文案", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
    const response = await handleAiStream(request({ value: "" }), config);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "invalid_request",
      message: "请填写内容",
    });
  });

  it("正常流式响应转发 delta、usage 与 done", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"你好"}}]}\n\n',
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n',
        'data: {"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\n',
        "data: [DONE]\n\n",
      ]),
    );

    const response = await handleAiStream(request({ value: "hi" }), config);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    const events = await readEvents(response);

    expect(events[0]).toEqual({ event: "delta", data: { text: "你好" } });
    expect(events.at(-1)).toEqual({
      event: "done",
      data: { usage: { prompt_tokens: 3, completion_tokens: 2 } },
    });
  });

  it("上游 finish_reason=length 时发送截断错误而不是 done", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"半截内容"}}]}\n\n',
        'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\n',
        "data: [DONE]\n\n",
      ]),
    );

    const response = await handleAiStream(request({ value: "hi" }), config);
    const events = await readEvents(response);

    expect(events[0]).toEqual({ event: "delta", data: { text: "半截内容" } });
    expect(events.at(-1)).toMatchObject({
      event: "error",
      data: { code: "upstream_error" },
    });
    expect(String(events.at(-1)?.data.message)).toContain("截断");
    expect(events.some((item) => item.event === "done")).toBe(false);
  });
});
