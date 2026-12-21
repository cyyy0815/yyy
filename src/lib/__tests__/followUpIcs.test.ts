import { describe, expect, it } from "vitest";
import type { JobApplication } from "../applications";
import {
  buildFollowUpIcs,
  escapeIcsText,
  localDateStamp,
} from "../followUpIcs";

function application(patch: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "app-1",
    company: "示例科技",
    role: "前端工程师",
    city: "上海",
    status: "applied",
    jd: "熟悉 React",
    applyUrl: "https://www.zhipin.com/job_detail/1.html",
    coverLetter: "",
    note: "",
    autoApplyLog: "",
    resumeTitle: "主简历",
    appliedAt: "2026-12-10",
    nextActionAt: "2026-12-22",
    createdAt: 1,
    updatedAt: 1,
    ...patch,
  };
}

const NOW = new Date(Date.UTC(2026, 11, 21, 8, 30, 0));

describe("escapeIcsText", () => {
  it("转义反斜杠、换行、逗号与分号", () => {
    expect(escapeIcsText("a\\b\nc,d;e")).toBe("a\\\\b\\nc\\,d\\;e");
  });
});

describe("buildFollowUpIcs", () => {
  it("没有可导出记录时返回 null", () => {
    expect(buildFollowUpIcs([], NOW)).toBeNull();
    expect(
      buildFollowUpIcs([application({ nextActionAt: "" })], NOW),
    ).toBeNull();
    expect(
      buildFollowUpIcs([application({ status: "offer" })], NOW),
    ).toBeNull();
    expect(
      buildFollowUpIcs([application({ nextActionAt: "2026-02-30" })], NOW),
    ).toBeNull();
  });

  it("按日期排序生成全天事件，并跳过已录用 / 未通过", () => {
    const result = buildFollowUpIcs(
      [
        application({ id: "b", nextActionAt: "2026-12-25", updatedAt: 2 }),
        application({ id: "a", nextActionAt: "2026-12-20", updatedAt: 1 }),
        application({ id: "c", status: "offer", nextActionAt: "2026-12-22" }),
        application({
          id: "d",
          status: "rejected",
          nextActionAt: "2026-12-22",
        }),
      ],
      NOW,
    );

    expect(result?.count).toBe(2);
    const content = result?.content ?? "";
    expect(content.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(content.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(content).toContain("DTSTAMP:20261221T083000Z");
    expect(content).toContain(
      "UID:resume-workshop-a@local\r\nDTSTAMP:20261221T083000Z\r\nDTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221",
    );
    // 较早的日期排在前面
    expect(content.indexOf("UID:resume-workshop-a@local")).toBeLessThan(
      content.indexOf("UID:resume-workshop-b@local"),
    );
    // 每个事件带当天上午 9 点的提醒
    expect(content).toContain(
      "BEGIN:VALARM\r\nTRIGGER:PT9H\r\nACTION:DISPLAY\r\nDESCRIPTION:跟进投递提醒\r\nEND:VALARM\r\nEND:VEVENT",
    );
    // 没有孤立 LF
    expect(content.replace(/\r\n/g, "")).not.toContain("\n");
    expect(content).not.toContain("resume-workshop-c@local");
    expect(content).not.toContain("resume-workshop-d@local");
  });

  it("跨月与跨年的结束日期正确", () => {
    const result = buildFollowUpIcs(
      [
        application({ id: "e1", nextActionAt: "2026-12-31" }),
        application({ id: "e2", nextActionAt: "2028-02-28" }),
      ],
      NOW,
    );
    expect(result?.content).toContain(
      "DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101",
    );
    expect(result?.content).toContain(
      "DTSTART;VALUE=DATE:20280228\r\nDTEND;VALUE=DATE:20280229",
    );
  });

  it("标题和描述中的特殊字符被转义", () => {
    const result = buildFollowUpIcs(
      [
        application({
          id: "esc",
          company: "示例,科技;公司",
          role: "前端\n工程师",
          note: "联系人：张\\三",
        }),
      ],
      NOW,
    );
    const content = result?.content ?? "";
    expect(content).toContain("SUMMARY:跟进投递：示例\\,科技\\;公司 · 前端\\n工程师");
    expect(content).toContain("备注：联系人：张\\\\三");
    expect(content).toContain("状态：已投");
  });

  it("超长描述按 UTF-8 字节折行且不截断中文", () => {
    const longNote = "跟进说明".repeat(40);
    const result = buildFollowUpIcs(
      [application({ id: "long", note: longNote })],
      NOW,
    );
    const content = result?.content ?? "";
    for (const line of content.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    // 去掉折行（CRLF + 前导空格）后能还原原始备注
    const unfolded = content.replace(/\r\n /g, "");
    expect(unfolded).toContain(`备注：${longNote}`);
  });

  it("本地日期戳格式为 YYYY-MM-DD", () => {
    expect(localDateStamp(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
