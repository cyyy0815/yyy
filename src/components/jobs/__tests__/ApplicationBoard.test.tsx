import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPLICATIONS_KEY, type JobApplication } from "@/lib/applications";
import { localDateStamp } from "@/lib/followUpIcs";
import { ApplicationBoard } from "../ApplicationBoard";

function daysFromToday(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return localDateStamp(date);
}

function application(patch: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "app-1",
    company: "示例科技",
    role: "前端工程师",
    city: "上海",
    status: "applied",
    jd: "负责 React 前端开发",
    applyUrl: "https://www.zhipin.com/job_detail/1.html",
    coverLetter: "",
    note: "周三面试",
    autoApplyLog: "已投递成功\n已填：姓名、手机",
    resumeTitle: "主简历",
    appliedAt: daysFromToday(-5),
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

describe("ApplicationBoard", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:qa");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("到期 / 逾期的下一步日期显示汇总与徽标，未来日期与终态不提醒", () => {
    seed([
      application({ id: "overdue", company: "逾期公司", nextActionAt: daysFromToday(-2) }),
      application({
        id: "today",
        company: "今日公司",
        status: "interview",
        nextActionAt: daysFromToday(0),
      }),
      application({ id: "future", company: "未来公司", nextActionAt: daysFromToday(3) }),
      application({
        id: "offer",
        company: "录用公司",
        status: "offer",
        nextActionAt: daysFromToday(-1),
      }),
      application({
        id: "rejected",
        company: "未通过公司",
        status: "rejected",
        nextActionAt: daysFromToday(-1),
      }),
    ]);
    render(<ApplicationBoard resumeTitle="主简历" />);

    expect(
      screen.getByText(/有 2 条投递需要跟进（今天到期或已逾期）/),
    ).toBeInTheDocument();
    expect(screen.getByText("已逾期 2 天")).toBeInTheDocument();
    expect(screen.getByText("今天跟进")).toBeInTheDocument();
    expect(screen.queryByText(/录用公司.*跟进/)).toBeNull();
  });

  it("导出跟进日历时下载 .ics 并提示条数", async () => {
    seed([
      application({ id: "a", nextActionAt: daysFromToday(1) }),
      application({ id: "b", status: "interview", nextActionAt: daysFromToday(2) }),
      application({ id: "c", status: "offer", nextActionAt: daysFromToday(1) }),
      application({ id: "d", nextActionAt: "" }),
    ]);
    render(<ApplicationBoard resumeTitle="主简历" />);

    const button = document.querySelector<HTMLButtonElement>(
      '[data-qa="application-export-ics"]',
    );
    expect(button?.disabled).toBe(false);
    fireEvent.click(button as HTMLButtonElement);

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "已导出 2 条跟进日程（.ics）",
      );
    });
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it("没有可导出记录时导出按钮禁用", () => {
    seed([application({ id: "a", nextActionAt: "" })]);
    render(<ApplicationBoard resumeTitle="主简历" />);
    expect(
      document.querySelector<HTMLButtonElement>('[data-qa="application-export-ics"]')
        ?.disabled,
    ).toBe(true);
  });

  it("新建投递时可用快捷按钮填写 / 清除下一步日期", async () => {
    render(<ApplicationBoard resumeTitle="主简历" />);

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="application-create"]') as HTMLButtonElement,
    );
    await screen.findByRole("dialog");

    const input = document.querySelector<HTMLInputElement>(
      '[data-qa="application-next-action"]',
    );
    expect(input?.value).toBe("");

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="application-next-action-3"]') as HTMLButtonElement,
    );
    expect(input?.value).toBe(daysFromToday(3));

    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="application-next-action-clear"]') as HTMLButtonElement,
    );
    expect(input?.value).toBe("");
  });

  it("展开详情显示备注、最近自动投递与 JD", () => {
    seed([application()]);
    render(<ApplicationBoard resumeTitle="主简历" />);

    fireEvent.click(screen.getByRole("button", { name: "详情" }));
    expect(screen.getAllByText("负责 React 前端开发").length).toBeGreaterThan(0);
    expect(screen.getByText("周三面试")).toBeInTheDocument();
    expect(
      document.querySelector('[data-qa="application-auto-apply-log"]')?.textContent,
    ).toContain("已投递成功");
  });

  it("删除记录走统一确认弹窗：取消保留，确认后移除", async () => {
    seed([application()]);
    render(<ApplicationBoard resumeTitle="主简历" />);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("示例科技 · 前端工程师");

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(readStored()).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    await screen.findByRole("dialog");
    fireEvent.click(
      document.querySelector<HTMLButtonElement>('[data-qa="confirm-ok"]') as HTMLButtonElement,
    );
    await waitFor(() => expect(readStored()).toHaveLength(0));
    expect(screen.queryByText("示例科技")).toBeNull();
  });
});
