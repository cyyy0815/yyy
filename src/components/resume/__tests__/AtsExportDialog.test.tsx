import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSampleResume } from "@/lib/defaultResume";
import { AtsExportDialog } from "../AtsExportDialog";

describe("AtsExportDialog", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:ats");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("预览纯文本与 Markdown，并支持切换格式与下载", () => {
    const onClose = vi.fn();
    render(
      <AtsExportDialog
        onClose={onClose}
        title="主简历"
        resume={createSampleResume()}
      />,
    );

    const preview = document.querySelector('[data-qa="ats-preview"]');
    expect(preview?.textContent).toContain("林一");
    expect(preview?.textContent).toContain("个人简介");
    expect(screen.getByRole("button", { name: "下载 .txt" })).toBeInTheDocument();

    fireEvent.click(document.querySelector('[data-qa="ats-format-markdown"]') as HTMLButtonElement);
    expect(preview?.textContent).toContain("# 林一");
    expect(preview?.textContent).toContain("## ");

    const download = document.querySelector<HTMLButtonElement>(
      '[data-qa="ats-download"]',
    );
    expect(download?.textContent).toContain(".md");
    fireEvent.click(download as HTMLButtonElement);
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);

    fireEvent.click(document.querySelector('[data-qa="ats-close"]') as HTMLButtonElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("粘贴 JD 后实时显示关键词覆盖率与未覆盖技能", () => {
    render(
      <AtsExportDialog
        onClose={vi.fn()}
        title="主简历"
        resume={createSampleResume()}
      />,
    );

    fireEvent.change(document.querySelector('[data-qa="ats-jd"]') as HTMLTextAreaElement, {
      target: { value: "岗位要求：熟悉 React、TypeScript，了解 Kubernetes 与 GraphQL。" },
    });

    const coverage = document.querySelector('[data-qa="ats-coverage"]');
    const score = Number(coverage?.getAttribute("data-score") ?? "0");
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(100);

    const missing = document.querySelector('[data-qa="ats-missing"]')?.textContent ?? "";
    expect(missing).toContain("未覆盖");
    expect(missing).toMatch(/Kubernetes|GraphQL/);
  });

  it("自动读取已保存的 JD 并计算覆盖", () => {
    localStorage.setItem("resume-workshop:jd", "熟悉 React 与 TypeScript");
    render(
      <AtsExportDialog
        onClose={vi.fn()}
        title="主简历"
        resume={createSampleResume()}
      />,
    );
    const textarea = document.querySelector('[data-qa="ats-jd"]') as HTMLTextAreaElement;
    expect(textarea.value).toBe("熟悉 React 与 TypeScript");
    expect(
      Number(
        document
          .querySelector('[data-qa="ats-coverage"]')
          ?.getAttribute("data-score") ?? "0",
      ),
    ).toBeGreaterThan(0);
  });
});
