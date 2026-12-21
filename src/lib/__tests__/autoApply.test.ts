import { describe, expect, it } from "vitest";
import {
  autoApplyStatusLabel,
  buildGreeting,
  canAutoApply,
  parseAutoApplyResult,
  type AutoApplyResult,
} from "../autoApply";
import { safeApplicationUrl, type JobApplication } from "../applications";
import { createEmptyResume } from "../types";

function application(patch: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "app-1",
    company: "示例科技",
    role: "前端工程师",
    city: "上海",
    status: "wishlist",
    jd: "熟悉 React",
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

describe("safeApplicationUrl", () => {
  it("只接受 http(s) 绝对地址", () => {
    expect(safeApplicationUrl("https://www.zhipin.com/job_detail/1.html")).toBe(
      "https://www.zhipin.com/job_detail/1.html",
    );
    expect(safeApplicationUrl(" http://example.com/a ")).toBe("http://example.com/a");
    expect(safeApplicationUrl("javascript:alert(1)")).toBe("");
    expect(safeApplicationUrl("data:text/html,hi")).toBe("");
    expect(safeApplicationUrl("not a url")).toBe("");
    expect(safeApplicationUrl("")).toBe("");
    expect(safeApplicationUrl(123)).toBe("");
  });
});

describe("canAutoApply", () => {
  it("缺少岗位链接时不可自动投递", () => {
    expect(canAutoApply(application()).ok).toBe(true);
    const missing = canAutoApply(application({ applyUrl: "" }));
    expect(missing.ok).toBe(false);
    expect(missing.reason).toContain("岗位链接");
  });

  it("已经投递过的记录默认拦截，避免重复投递", () => {
    const applied = canAutoApply(application({ status: "applied" }));
    expect(applied.ok).toBe(false);
    expect(applied.reason).toContain("已投");
    expect(canAutoApply(application({ status: "offer" })).ok).toBe(false);
    expect(canAutoApply(application({ status: "wishlist" })).ok).toBe(true);
  });
});

describe("buildGreeting", () => {
  const resume = {
    ...createEmptyResume(),
    basic: {
      ...createEmptyResume().basic,
      name: "林一",
      headline: "前端工程师",
    },
  };

  it("优先使用岗位求职信并压缩空白", () => {
    const text = buildGreeting(
      application({ coverLetter: "  您好，\n\n我是林一  " }),
      resume,
    );
    expect(text).toBe("您好， 我是林一");
  });

  it("没有求职信时生成默认打招呼语", () => {
    const text = buildGreeting(application({ role: "高级前端工程师" }), resume);
    expect(text).toContain("林一");
    expect(text).toContain("前端工程师");
    expect(text).toContain("高级前端工程师");
    expect(text.length).toBeLessThanOrEqual(500);
  });

  it("空简历也能生成可发送的默认文案", () => {
    const text = buildGreeting(application(), createEmptyResume());
    expect(text).toContain("您好");
    expect(text).toContain("前端工程师");
  });
});

describe("parseAutoApplyResult", () => {
  it("收敛扩展回传结果，字段有上限", () => {
    const result = parseAutoApplyResult({
      taskId: " t1 ",
      status: "needs_user",
      message: " x".repeat(600),
      filled: ["姓名", 1, "手机", "姓名"],
      trace: ["点击提交"],
      url: "https://www.zhipin.com/job_detail/1.html",
    });
    expect(result).not.toBeNull();
    expect(result?.taskId).toBe("t1");
    expect(result?.status).toBe("needs_user");
    expect(result?.message.length).toBeLessThanOrEqual(500);
    expect(result?.filled).toEqual(["姓名", "手机", "姓名"]);
    expect(result?.trace).toEqual(["点击提交"]);
    expect(result?.url).toBe("https://www.zhipin.com/job_detail/1.html");
  });

  it("拒绝未知状态、缺少 taskId 与非对象", () => {
    expect(parseAutoApplyResult(null)).toBeNull();
    expect(parseAutoApplyResult("x")).toBeNull();
    expect(parseAutoApplyResult({ taskId: "t1", status: "done" })).toBeNull();
    expect(parseAutoApplyResult({ status: "failed" })).toBeNull();
  });

  it("危险链接被清空", () => {
    const result: AutoApplyResult | null = parseAutoApplyResult({
      taskId: "t1",
      status: "failed",
      url: "javascript:alert(1)",
    });
    expect(result?.url).toBe("");
  });

  it("状态文案齐全", () => {
    expect(autoApplyStatusLabel("submitted")).toBe("已投递");
    expect(autoApplyStatusLabel("needs_user")).toBe("需人工处理");
    expect(autoApplyStatusLabel("failed")).toBe("失败");
    expect(autoApplyStatusLabel("unsupported")).toBe("未适配");
  });
});
