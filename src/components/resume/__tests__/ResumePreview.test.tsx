import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyResume, newId } from "@/lib/types";
import { ResumePreview } from "../ResumePreview";

let paperHeight = 2500;

// 用同步的轻量模板替身，专注验证预览的缩放、分页与高度监听逻辑。
vi.mock("../templates", () => ({
  ResumePaper: ({ template }: { template: string }) => (
    <div className="resume-paper" data-template={template}>
      模板预览
    </div>
  ),
}));

class MockResizeObserver {
  static instances: MockResizeObserver[] = [];
  callback: ResizeObserverCallback;
  targets = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    MockResizeObserver.instances.push(this);
  }

  observe(target: Element) {
    this.targets.add(target);
  }

  unobserve(target: Element) {
    this.targets.delete(target);
  }

  disconnect() {
    this.targets.clear();
  }

  trigger() {
    this.callback([], this as unknown as ResizeObserver);
  }
}

describe("ResumePreview", () => {
  beforeEach(() => {
    paperHeight = 2500;
    MockResizeObserver.instances = [];
    vi.stubGlobal("ResizeObserver", MockResizeObserver);
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get() {
        return this.classList.contains("resume-paper") ? paperHeight : 0;
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    // 删除覆盖的 scrollHeight，恢复原型默认实现
    delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
  });

  it("按纸面高度计算页数并回报给父组件", async () => {
    const onPageCountChange = vi.fn();
    const { container } = render(
      <ResumePreview
        resume={createEmptyResume()}
        template="modern"
        onPageCountChange={onPageCountChange}
      />,
    );

    const badge = container.querySelector('[data-qa="preview-pages"]');
    // 2500px ≈ 首页 1092 + 续页 1062 → 3 页
    await waitFor(() =>
      expect(badge?.getAttribute("data-pages")).toBe("3"),
    );
    expect(badge?.textContent).toContain("约 3 页 A4");
    expect(badge?.textContent).toContain("建议精简到 1 页");
    await waitFor(() => expect(onPageCountChange).toHaveBeenCalledWith(3));
  });

  it("纸面高度变化时重新计算页数", async () => {
    const { container } = render(
      <ResumePreview resume={createEmptyResume()} template="modern" />,
    );
    const badge = container.querySelector('[data-qa="preview-pages"]');
    await waitFor(() =>
      expect(badge?.getAttribute("data-pages")).toBe("3"),
    );

    paperHeight = 800;
    const observer = MockResizeObserver.instances.find((instance) =>
      [...instance.targets].some((target) => target.id === "resume-print"),
    );
    expect(observer).toBeDefined();
    act(() => {
      observer?.trigger();
    });

    await waitFor(() =>
      expect(badge?.getAttribute("data-pages")).toBe("1"),
    );
    expect(badge?.textContent).toContain("打印自带页码");
  });

  it("手动分页条目让页数不少于分页数", async () => {
    paperHeight = 800;
    const base = createEmptyResume();
    const resume = {
      ...base,
      experiences: [
        {
          id: newId(),
          company: "甲公司",
          role: "前端",
          start: "2021.01",
          end: "2022.01",
          description: "开发",
        },
        {
          id: newId(),
          company: "乙公司",
          role: "前端",
          start: "2022.02",
          end: "至今",
          description: "开发",
          pageBreakBefore: true,
        },
      ],
    };
    const { container } = render(
      <ResumePreview resume={resume} template="classic" />,
    );
    await waitFor(() =>
      expect(
        container.querySelector('[data-qa="preview-pages"]')?.getAttribute("data-pages"),
      ).toBe("2"),
    );
  });
});
