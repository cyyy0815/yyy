import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clientIp,
  isSameOriginRequest,
  jsonError,
  readJsonBody,
  sse,
  takeRateLimit,
} from "../ai/http";

afterEach(() => {
  vi.unstubAllEnvs();
});

function nextRequest(
  url: string,
  init: ConstructorParameters<typeof NextRequest>[1] = {},
): NextRequest {
  return new NextRequest(url, init);
}

describe("clientIp", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("默认只信任 X-Forwarded-For 最右侧一跳", () => {
    const request = nextRequest("http://localhost/api/ai/generate", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2, 3.3.3.3" },
    });
    expect(clientIp(request)).toBe("3.3.3.3");
  });

  it("TRUSTED_PROXY_HOPS 控制信任的代理层数", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    const request = nextRequest("http://localhost/api/ai/generate", {
      headers: { "x-forwarded-for": "1.1.1.1, 2.2.2.2, 3.3.3.3" },
    });
    expect(clientIp(request)).toBe("2.2.2.2");
  });

  it("没有转发头时退回 x-real-ip 或 local", () => {
    expect(clientIp(nextRequest("http://localhost/"))).toBe("local");
    expect(
      clientIp(
        nextRequest("http://localhost/", {
          headers: { "x-real-ip": "9.9.9.9" },
        }),
      ),
    ).toBe("9.9.9.9");
  });
});

describe("isSameOriginRequest", () => {
  it("同源 Origin / Host 通过，跨源与跨站拒绝", () => {
    expect(
      isSameOriginRequest(
        nextRequest("http://localhost/api/ai/generate", {
          headers: { origin: "http://localhost", host: "localhost" },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginRequest(
        nextRequest("http://localhost/api/ai/generate", {
          headers: { origin: "https://evil.example", host: "localhost" },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginRequest(
        nextRequest("http://localhost/api/ai/generate", {
          headers: { "sec-fetch-site": "cross-site" },
        }),
      ),
    ).toBe(false);
  });

  it("没有 Origin 的非浏览器调用不被同源校验拦截", () => {
    expect(isSameOriginRequest(nextRequest("http://localhost/api/ai"))).toBe(
      true,
    );
  });
});

describe("takeRateLimit", () => {
  it("同一 scope 超过 10 次后被限制，不同 scope 互不影响", async () => {
    const ip = `10.0.0.${Math.floor(Math.random() * 250) + 1}`;
    for (let index = 0; index < 10; index += 1) {
      expect(await takeRateLimit(ip, "generate")).toBe(true);
    }
    expect(await takeRateLimit(ip, "generate")).toBe(false);
    expect(await takeRateLimit(ip, "plan")).toBe(true);
  });

  it("配置 Upstash 时走共享计数 /pipeline", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com/");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token-1");
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ result: 1 }, { result: 1 }],
      } as Response);

    expect(await takeRateLimit("8.8.8.8", "generate")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://redis.example.com/pipeline");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-1",
    );
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual([
      ["INCR", "resume-workshop:ratelimit:generate:8.8.8.8"],
      ["EXPIRE", "resume-workshop:ratelimit:generate:8.8.8.8", "600", "NX"],
    ]);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => [{ result: 11 }, { result: 0 }],
    } as Response);
    expect(await takeRateLimit("8.8.8.8", "generate")).toBe(false);
  });

  it("共享存储失败时回退到内存限流", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token-1");
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network"));

    const ip = "10.9.9.9";
    for (let index = 0; index < 10; index += 1) {
      expect(await takeRateLimit(ip, "full")).toBe(true);
    }
    expect(await takeRateLimit(ip, "full")).toBe(false);
  });
});

describe("readJsonBody", () => {
  it("Content-Length 超限直接拒绝", async () => {
    const request = nextRequest("http://localhost/api/ai", {
      method: "POST",
      headers: { "content-length": "999999" },
      body: "x".repeat(64),
    });
    await expect(readJsonBody(request, 1024)).resolves.toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("分块读取超过上限时立即取消", async () => {
    const request = nextRequest("http://localhost/api/ai", {
      method: "POST",
      body: "x".repeat(2048),
    });
    await expect(readJsonBody(request, 1024)).resolves.toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("正常请求返回原文", async () => {
    const request = nextRequest("http://localhost/api/ai", {
      method: "POST",
      body: JSON.stringify({ ok: true }),
    });
    await expect(readJsonBody(request)).resolves.toEqual({
      ok: true,
      text: '{"ok":true}',
    });
  });
});

describe("响应辅助函数", () => {
  it("jsonError 带错误码与 no-store，sse 编码事件名与 data", async () => {
    const response = jsonError(429, "rate_limited", "稍后再试");
    expect(response.status).toBe(429);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      code: "rate_limited",
      message: "稍后再试",
    });

    const chunk = sse("delta", { text: "你好" });
    expect(new TextDecoder().decode(chunk)).toBe(
      'event: delta\ndata: {"text":"你好"}\n\n',
    );
  });
});
