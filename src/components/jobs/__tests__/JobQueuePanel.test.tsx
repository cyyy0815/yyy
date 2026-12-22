import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPLICATIONS_KEY, type JobApplication } from "@/lib/applications";
import type { AutoApplyTask } from "@/lib/autoApply";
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

  it("导入带链接的岗位时把链接写入投递记录，供自动投递使用", async () => {
    render(<JobQueuePanel {...baseProps} />);
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="job-import-open"]') as HTMLButtonElement,
    );
    await screen.findByRole("dialog");

    setTextareaValue(
      [
        "甲公司 | 前端工程师",
        "负责 React 与 TypeScript 前端开发。",
        "链接：https://www.zhipin.com/job_detail/1.html",
      ].join("\n"),
    );
    const submit = document.querySelector<HTMLButtonElement>(
      '[data-qa="job-import-submit"]',
    );
    await waitFor(() => expect(submit?.disabled).toBe(false));
    fireEvent.click(submit as HTMLButtonElement);

    await waitFor(() => expect(readStored()).toHaveLength(1));
    expect(readStored()[0].applyUrl).toBe(
      "https://www.zhipin.com/job_detail/1.html",
    );
    expect(readStored()[0].jd).not.toContain("链接：");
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

  function connectExtension() {
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: window,
          origin: window.location.origin,
          data: { source: "resume-workshop-extension", type: "hello", version: "0.3.0" },
        }),
      );
    });
  }

  it("批量自动投递依次发送只填表任务，并写入投递记录", async () => {
    seed([
      application({
        id: "a",
        company: "甲公司",
        applyUrl: "https://www.zhipin.com/job_detail/1.html",
      }),
      application({
        id: "b",
        company: "乙公司",
        applyUrl: "https://www.lagou.com/jobs/2.html",
      }),
      application({ id: "c", company: "无链接公司", applyUrl: "" }),
    ]);
    const tasks: AutoApplyTask[] = [];
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        type?: string;
        task?: AutoApplyTask;
      };
      if (data?.source !== "resume-workshop" || data.type !== "auto-apply-run" || !data.task) {
        return;
      }
      const task = data.task;
      tasks.push(task);
      window.setTimeout(() => {
        act(() => {
          window.dispatchEvent(
            new MessageEvent("message", {
              source: window,
              origin: window.location.origin,
              data: {
                source: "resume-workshop-extension",
                type: "auto-apply-result",
                payload: {
                  taskId: task.taskId,
                  status: "needs_user",
                  message: "已填写表单，未勾选自动提交，请到页面确认后手动提交",
                  filled: ["姓名", "手机"],
                  trace: ["点击「立即投递」"],
                  url: task.url,
                },
              },
            }),
          );
        });
      }, 0);
    };
    window.addEventListener("message", onMessage);
    try {
      render(<JobQueuePanel {...baseProps} />);
      connectExtension();
      await screen.findByText(/自动投递扩展已连接 v0.3.0/);

      const selects = Array.from(
        document.querySelectorAll<HTMLInputElement>('[data-qa="job-select"]'),
      );
      expect(selects).toHaveLength(3);
      // 没有岗位链接的记录不可勾选
      expect(selects.filter((input) => input.disabled)).toHaveLength(1);
      expect(
        document.querySelector<HTMLButtonElement>('[data-qa="job-batch-auto-apply"]')
          ?.disabled,
      ).toBe(true);

      fireEvent.click(
        document.querySelector<HTMLInputElement>('[data-qa="job-select-all"]') as HTMLInputElement,
      );
      const batchButton = document.querySelector<HTMLButtonElement>(
        '[data-qa="job-batch-auto-apply"]',
      );
      expect(batchButton?.disabled).toBe(false);
      fireEvent.click(batchButton as HTMLButtonElement);

      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("批量自动投递（只填表）");
      fireEvent.click(
        document.querySelector<HTMLButtonElement>('[data-qa="confirm-ok"]') as HTMLButtonElement,
      );

      await waitFor(() => expect(tasks).toHaveLength(2));
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "批量投递完成：2 条已填表待你确认提交，0 条已提交，0 条需处理",
        ),
      );
      expect(tasks.every((task) => task.autoSubmit === false)).toBe(true);
      expect(tasks.map((task) => task.company)).toEqual(["甲公司", "乙公司"]);
      expect(tasks[0].greeting).toContain("前端工程师");

      const stored = readStored();
      expect(stored.every((item) => item.status === "wishlist")).toBe(true);
      expect(stored.find((item) => item.id === "a")?.autoApplyLog).toContain(
        "[批量自动投递]",
      );
      expect(stored.find((item) => item.id === "a")?.autoApplyLog).toContain(
        "已填：姓名、手机",
      );
      expect(document.querySelectorAll('[data-qa="job-batch-result"]')).toHaveLength(2);
    } finally {
      window.removeEventListener("message", onMessage);
    }
  });

  it("批量投递等待时可以停止，不覆盖上一次投递轨迹", async () => {
    seed([
      application({
        id: "a",
        company: "甲公司",
        autoApplyLog: "上一次记录",
        applyUrl: "https://www.zhipin.com/job_detail/1.html",
      }),
    ]);
    const tasks: AutoApplyTask[] = [];
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        type?: string;
        task?: AutoApplyTask;
      };
      if (data?.source === "resume-workshop" && data.type === "auto-apply-run" && data.task) {
        tasks.push(data.task);
      }
    };
    window.addEventListener("message", onMessage);
    try {
      render(<JobQueuePanel {...baseProps} />);
      connectExtension();
      await screen.findByText(/自动投递扩展已连接/);
      fireEvent.click(
        document.querySelector<HTMLInputElement>('[data-qa="job-select-all"]') as HTMLInputElement,
      );
      fireEvent.click(
        document.querySelector<HTMLButtonElement>('[data-qa="job-batch-auto-apply"]') as HTMLButtonElement,
      );
      await screen.findByRole("dialog");
      fireEvent.click(
        document.querySelector<HTMLButtonElement>('[data-qa="confirm-ok"]') as HTMLButtonElement,
      );
      await waitFor(() => expect(tasks).toHaveLength(1));

      fireEvent.click(
        document.querySelector<HTMLButtonElement>('[data-qa="job-batch-stop"]') as HTMLButtonElement,
      );
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "已停止批量投递：0 条已填表，0 条已提交，0 条需处理",
        ),
      );
      expect(readStored()[0].autoApplyLog).toBe("上一次记录");
    } finally {
      window.removeEventListener("message", onMessage);
    }
  });
});
