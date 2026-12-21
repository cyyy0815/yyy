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
  it("同一 scope 超过 10 次后被限制，不同 scope 互不影响", () => {
    const ip = `10.0.0.${Math.floor(Math.random() * 250) + 1}`;
    for (let index = 0; index < 10; index += 1) {
      expect(takeRateLimit(ip, "generate")).toBe(true);
    }
    expect(takeRateLimit(ip, "generate")).toBe(false);
    expect(takeRateLimit(ip, "plan")).toBe(true);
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
