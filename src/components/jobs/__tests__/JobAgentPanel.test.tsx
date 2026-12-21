import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPLICATIONS_KEY, type JobApplication } from "@/lib/applications";
import { createEmptyResume } from "@/lib/types";
import { JobAgentPanel } from "../JobAgentPanel";

const JD = "负责 React 与 TypeScript 前端开发，熟悉工程化与性能优化。";

function application(patch: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "app-1",
    company: "示例科技",
    role: "前端工程师",
    city: "上海",
    status: "wishlist",
    jd: JD,
    applyUrl: "https://www.zhipin.com/job_detail/1.html",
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

function readStoredApplications(): JobApplication[] {
  return JSON.parse(localStorage.getItem(APPLICATIONS_KEY) || "[]");
}

function postFromExtension(data: Record<string, unknown>) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        source: window,
        origin: window.location.origin,
        data: {
          source: "resume-workshop-extension",
          ...data,
        },
      }),
    );
  });
}

describe("JobAgentPanel 自动投递", () => {
  let runMessages: Array<{
    taskId: string;
    autoSubmit: boolean;
    greeting: string;
  }> = [];
  let onMessage: (event: MessageEvent) => void;
  let onClose: () => void;

  beforeEach(() => {
    localStorage.clear();
    runMessages = [];
    onClose = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ configured: false, model: "mock" }),
    } as Response);

    onMessage = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        type?: string;
        task?: { taskId: string; autoSubmit: boolean; greeting: string };
      };
      if (
        data?.source === "resume-workshop" &&
        data.type === "auto-apply-run" &&
        data.task
      ) {
        runMessages.push(data.task);
      }
    };
    window.addEventListener("message", onMessage);
  });

  afterEach(() => {
    window.removeEventListener("message", onMessage);
    localStorage.clear();
  });

  function renderPanel() {
    render(
      <JobAgentPanel
        resume={{ ...createEmptyResume(), basic: { ...createEmptyResume().basic, name: "林一" } }}
        onChange={vi.fn()}
        job={{
          company: "示例科技",
          role: "前端工程师",
          jd: JD,
          applicationId: "app-1",
        }}
        onClose={onClose}
      />,
    );
  }

  async function waitForAutoApplyReady() {
    await waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-run-auto_apply"]',
      );
      expect(button).not.toBeNull();
      expect(button?.disabled).toBe(false);
    });
  }

  async function connectExtension() {
    postFromExtension({ type: "hello", version: "0.3.0" });
    await waitForAutoApplyReady();
  }

  async function openConfirmPanel() {
    const run = document.querySelector<HTMLButtonElement>(
      '[data-qa="agent-run-auto_apply"]',
    );
    expect(run).not.toBeNull();
    fireEvent.click(run as HTMLButtonElement);
    await screen.findByText("确认自动投递");
  }

  it("确认面板默认不自动提交；不勾选时把 autoSubmit=false 交给扩展并停在待人工确认", async () => {
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify([application()]));
    renderPanel();
    await connectExtension();
    await openConfirmPanel();

    const checkbox = document.querySelector<HTMLInputElement>(
      '[data-qa="agent-auto-apply-submit"]',
    );
    expect(checkbox?.checked).toBe(false);

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-auto-apply-confirm"]',
      ) as HTMLButtonElement,
    );

    await waitFor(() => expect(runMessages).toHaveLength(1));
    expect(runMessages[0].autoSubmit).toBe(false);
    expect(runMessages[0].greeting).toContain("林一");

    postFromExtension({
      type: "auto-apply-result",
      payload: {
        taskId: runMessages[0].taskId,
        status: "needs_user",
        message: "已填写表单，未勾选自动提交，请到页面确认后手动提交",
        filled: ["姓名", "手机"],
        trace: ["点击「立即投递」"],
        url: "https://www.zhipin.com/job_detail/1.html",
      },
    });

    await waitFor(() => {
      expect(
        document.querySelector('[data-qa="agent-status-auto_apply"]')
          ?.textContent,
      ).toBe("已跳过");
    });
    expect(screen.getAllByText(/未勾选自动提交/).length).toBeGreaterThan(0);
    expect(readStoredApplications()[0].status).toBe("wishlist");
    expect(readStoredApplications()[0].autoApplyLog).toContain("未勾选自动提交");
    expect(readStoredApplications()[0].autoApplyLog).toContain("已填：姓名、手机");
  });

  it("勾选自动提交并成功后写入工具轨迹，投递记录变为已投", async () => {
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify([application()]));
    renderPanel();
    await connectExtension();
    await openConfirmPanel();

    fireEvent.click(
      document.querySelector<HTMLInputElement>(
        '[data-qa="agent-auto-apply-submit"]',
      ) as HTMLInputElement,
    );
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-auto-apply-confirm"]',
      ) as HTMLButtonElement,
    );

    await waitFor(() => expect(runMessages).toHaveLength(1));
    expect(runMessages[0].autoSubmit).toBe(true);

    postFromExtension({
      type: "auto-apply-result",
      payload: {
        taskId: runMessages[0].taskId,
        status: "submitted",
        message: "已投递成功",
        filled: ["姓名", "手机"],
        trace: ["点击「立即投递」", "点击「确认投递」提交"],
        url: "https://www.zhipin.com/job_detail/1.html",
      },
    });

    await waitFor(() => {
      expect(
        document.querySelector('[data-qa="agent-status-auto_apply"]')
          ?.textContent,
      ).toBe("已完成");
    });
    expect(screen.getAllByText(/已投递成功/).length).toBeGreaterThan(0);
    expect(readStoredApplications()[0].status).toBe("applied");
    expect(readStoredApplications()[0].appliedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(readStoredApplications()[0].autoApplyLog).toContain("已投递成功");
    expect(readStoredApplications()[0].autoApplyLog).toContain("执行轨迹");
  });

  it("已投递过的记录会被拦截，不弹出确认面板也不发送任务", async () => {
    localStorage.setItem(
      APPLICATIONS_KEY,
      JSON.stringify([application({ status: "applied" })]),
    );
    renderPanel();
    await connectExtension();

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-run-auto_apply"]',
      ) as HTMLButtonElement,
    );

    await screen.findAllByText(/避免重复投递/);
    expect(
      document.querySelector('[data-qa="agent-auto-apply-confirm-panel"]'),
    ).toBeNull();
    expect(runMessages).toHaveLength(0);
    expect(readStoredApplications()[0].status).toBe("applied");
  });

  it("等待扩展响应时可以取消等待，且不覆盖投递记录里的上一次轨迹", async () => {
    localStorage.setItem(
      APPLICATIONS_KEY,
      JSON.stringify([application({ autoApplyLog: "上一次投递记录" })]),
    );
    renderPanel();
    await connectExtension();
    await openConfirmPanel();
    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-auto-apply-confirm"]',
      ) as HTMLButtonElement,
    );

    await waitFor(() => expect(runMessages).toHaveLength(1));
    const cancelWait = await screen.findByText("取消等待");
    fireEvent.click(cancelWait);

    await waitFor(() => {
      expect(
        document.querySelector('[data-qa="agent-status-auto_apply"]')
          ?.textContent,
      ).toBe("已跳过");
    });
    expect(screen.getAllByText(/已取消等待扩展响应/).length).toBeGreaterThan(0);
    expect(readStoredApplications()[0].autoApplyLog).toBe("上一次投递记录");
  });

  it("可以用当前简历一键生成 Word 附件", async () => {
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify([application()]));
    renderPanel();
    await connectExtension();

    fireEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-qa="agent-auto-apply-generate-file"]',
      ) as HTMLButtonElement,
    );

    const saved = await screen.findByText(/将上传：.*\.docx/, {}, { timeout: 5000 });
    expect(saved.textContent).toContain("林一");
  });
});
