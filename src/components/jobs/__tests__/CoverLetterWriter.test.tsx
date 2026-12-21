import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSavedJd, saveJd } from "@/lib/jdStorage";
import { createEmptyResume } from "@/lib/types";
import { CoverLetterWriter } from "../CoverLetterWriter";

function sseResponse(text: string): Response {
  const encoder = new TextEncoder();
  const chunks = [
    `event: delta\ndata: ${JSON.stringify({ text: text.slice(0, 12) })}\n\n`,
    `event: delta\ndata: ${JSON.stringify({ text: text.slice(12) })}\n\n`,
    "event: done\ndata: {}\n\n",
  ];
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

function sampleResume() {
  const base = createEmptyResume();
  return {
    ...base,
    basic: {
      ...base.basic,
      name: "林一",
      headline: "前端工程师",
      email: "linyi@example.com",
      phone: "13800000000",
      summary: "3 年前端开发经验，主导中后台平台重构，熟悉 React。",
    },
    intent: {
      ...base.intent,
      targetRole: "高级前端工程师",
      experience: "3-5年",
    },
    skills: ["React", "TypeScript", "Node.js"],
  };
}

describe("CoverLetterWriter", () => {
  let generateBody: Record<string, unknown> | null = null;

  beforeEach(() => {
    localStorage.clear();
    clearSavedJd();
    generateBody = null;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("/api/ai/status")) {
        return new Response(
          JSON.stringify({ configured: true, model: "mock" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/ai/generate")) {
        generateBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return sseResponse(
          "尊敬的招聘负责人：\n\n我有 3 年前端开发经验，熟悉 React，并使用 Kafka 构建数据管线。\n\n此致\n敬礼",
        );
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
  });

  afterEach(() => {
    localStorage.clear();
    clearSavedJd();
  });

  it("打开弹窗预填素材与已保存 JD，生成后显示结果与事实核对，且请求不含联系方式", async () => {
    saveJd("岗位要求：熟悉 React 与 Node.js，负责前端架构。");
    render(<CoverLetterWriter resume={sampleResume()} />);

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="cover-letter-open"]') as HTMLButtonElement,
    );
    await screen.findByRole("dialog");
    expect(
      (document.querySelector('[data-qa="cover-role"]') as HTMLInputElement).value,
    ).toBe("高级前端工程师");
    expect(
      (document.querySelector('[data-qa="cover-years"]') as HTMLInputElement).value,
    ).toBe("3-5年");
    await waitFor(() =>
      expect(
        (document.querySelector('[data-qa="cover-brief"]') as HTMLTextAreaElement)
          .value,
      ).toContain("核心技能：React、TypeScript、Node.js"),
    );
    expect(
      (document.querySelector('[data-qa="cover-jd"]') as HTMLTextAreaElement).value,
    ).toContain("熟悉 React 与 Node.js");

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="cover-generate"]') as HTMLButtonElement,
    );

    await waitFor(() => {
      const output = document.querySelector<HTMLTextAreaElement>(
        '[data-qa="cover-output"]',
      );
      expect(output?.value).toContain("尊敬的招聘负责人：");
    });

    expect(generateBody).toMatchObject({
      section: "cover",
      mode: "draft",
      role: "高级前端工程师",
      years: "3-5年",
      tone: "professional",
      language: "zh",
    });
    expect(String(generateBody?.jd)).toContain("熟悉 React 与 Node.js");
    const serialized = JSON.stringify(generateBody);
    expect(serialized).not.toContain("林一");
    expect(serialized).not.toContain("linyi@example.com");
    expect(serialized).not.toContain("13800000000");

    // 生成结果里的 Kafka 不在素材中，应被事实核对标出
    await waitFor(() => {
      const factCheck = document.querySelector('[data-qa="fact-check"]');
      expect(Number(factCheck?.getAttribute("data-warning-count"))).toBeGreaterThan(0);
      expect(factCheck?.textContent).toContain("Kafka");
    });
    expect(document.querySelector('[data-qa="cover-copy"]')).not.toBeNull();
    expect(document.querySelector('[data-qa="cover-download"]')).not.toBeNull();
  });

  it("素材为空时不发起生成并提示先填写", async () => {
    render(<CoverLetterWriter resume={sampleResume()} />);
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="cover-letter-open"]') as HTMLButtonElement,
    );
    await screen.findByRole("dialog");
    await waitFor(() =>
      expect(
        (document.querySelector('[data-qa="cover-brief"]') as HTMLTextAreaElement)
          .value.length,
      ).toBeGreaterThan(0),
    );

    fireEvent.change(
      document.querySelector('[data-qa="cover-brief"]') as HTMLTextAreaElement,
      { target: { value: "   " } },
    );
    const generate = document.querySelector<HTMLButtonElement>(
      '[data-qa="cover-generate"]',
    );
    expect(generate?.disabled).toBe(true);
    expect(generateBody).toBeNull();
  });
});
