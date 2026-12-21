import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPLICATIONS_KEY, type JobApplication } from "@/lib/applications";
import { createEmptyResume } from "@/lib/types";
import { JobQueuePanel } from "../JobQueuePanel";

function application(patch: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "app-1",
    company: "示例科技",
    role: "前端工程师",
    city: "上海",
    status: "wishlist",
    jd: "负责 React 与 TypeScript 前端开发，熟悉工程化与性能优化。",
    applyUrl: "",
    coverLetter: "",
    note: "",
    autoApplyLog: "",
    resumeTitle: "主简历",
    appliedAt: "",
    nextActionAt: "",
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

function seed(applications: JobApplication[]) {
  localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(applications));
}

function readStored(): JobApplication[] {
  return JSON.parse(localStorage.getItem(APPLICATIONS_KEY) || "[]");
}

const baseProps = {
  resume: createEmptyResume(),
  resumeTitle: "主简历",
  onAddSkill: vi.fn(),
  onChange: vi.fn(),
  onPrepareCoverLetter: vi.fn(),
  onOpenAiWriter: vi.fn(),
};

function setTextareaValue(value: string) {
  const textarea = document.querySelector<HTMLTextAreaElement>(
    '[aria-label="粘贴岗位描述"]',
  );
  if (!textarea) throw new Error("textarea not found");
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("JobQueuePanel", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("批量导入 JD 后按匹配度排队并提示条数", async () => {
    render(<JobQueuePanel {...baseProps} />);
    expect(screen.getByText(/还没有待投岗位/)).toBeInTheDocument();

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="job-import-open"]') as HTMLButtonElement,
    );
    await screen.findByRole("dialog");

    setTextareaValue(
      [
        "甲公司 | 前端工程师",
        "负责 React 与 TypeScript 前端开发，熟悉工程化与性能优化。",
        "---",
        "乙公司 | 后端工程师",
        "负责 Java 与 Spring Boot 后端服务开发，熟悉 MySQL 与 Redis。",
      ].join("\n"),
    );

    const submit = document.querySelector<HTMLButtonElement>(
      '[data-qa="job-import-submit"]',
    );
    await waitFor(() => expect(submit?.disabled).toBe(false));
    fireEvent.click(submit as HTMLButtonElement);

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "已导入 2 条岗位，按匹配度排序",
      ),
    );
    const rows = document.querySelectorAll('[data-qa="job-queue-list"] li');
    expect(rows).toHaveLength(2);
    expect(readStored().map((item) => item.company)).toEqual(
      expect.arrayContaining(["甲公司", "乙公司"]),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("移除岗位走统一确认弹窗：取消保留，确认后移除", async () => {
    seed([application()]);
    render(<JobQueuePanel {...baseProps} />);

    fireEvent.click(screen.getByRole("button", { name: "移除" }));
    await screen.findByText("移除岗位");

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(readStored()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "移除" }));
    await screen.findByText("移除岗位");
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="confirm-ok"]') as HTMLButtonElement,
    );
    await waitFor(() => expect(readStored()).toHaveLength(0));
    expect(screen.getByText(/还没有待投岗位/)).toBeInTheDocument();
  });
});
