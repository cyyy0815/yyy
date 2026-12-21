import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyResume, newId } from "@/lib/types";
import { JobsPanel } from "../JobsPanel";

function frontendResume() {
  const base = createEmptyResume();
  return {
    ...base,
    basic: {
      ...base.basic,
      name: "林一",
      headline: "前端工程师",
      summary: "3 年前端开发经验，熟悉 React 与 TypeScript。",
    },
    intent: {
      ...base.intent,
      targetRole: "前端工程师",
      targetCity: "杭州",
    },
    skills: ["React", "TypeScript", "HTML", "CSS"],
    experiences: [
      {
        id: newId(),
        company: "示例科技",
        role: "前端工程师",
        start: "2021.07",
        end: "至今",
        description: "负责中后台前端开发。",
      },
    ],
  };
}

function baseProps(resume = frontendResume()) {
  return {
    resume,
    resumeTitle: "主简历",
    onGoEdit: vi.fn(),
    onAddSkill: vi.fn(),
    onOpenAiWriter: vi.fn(),
    onCapturedJobs: vi.fn(),
    onChange: vi.fn(),
  };
}

describe("JobsPanel", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("简历为空时显示引导，保留采集入口与待投清单，并可回到编辑页", () => {
    const props = baseProps(createEmptyResume());
    render(<JobsPanel {...props} />);

    expect(screen.getByText("先填写简历，才能推荐文章")).toBeInTheDocument();
    expect(document.querySelector('[data-qa="job-queue"]')).not.toBeNull();
    expect(screen.queryByText("根据简历，找到该搜的岗位")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "去填写" }));
    expect(props.onGoEdit).toHaveBeenCalledTimes(1);
  });

  it("有简历时展示匹配结果、可点击的缺失技能与招聘站搜索入口", () => {
    const props = baseProps();
    render(<JobsPanel {...props} />);

    expect(screen.getByText("根据简历，找到该搜的岗位")).toBeInTheDocument();
    expect(document.querySelector('[data-qa="match-section"]')).not.toBeNull();
    expect(document.querySelector('[data-qa="skill-match"]')).not.toBeNull();
    expect(document.querySelector('[data-qa="application-board"]')).not.toBeNull();

    // 缺失核心技能可点击补进简历
    const missingButton = document.querySelector<HTMLButtonElement>(
      '[data-qa="skill-match"] button[aria-label^="添加技能"]',
    );
    expect(missingButton).not.toBeNull();
    fireEvent.click(missingButton as HTMLButtonElement);
    expect(props.onAddSkill).toHaveBeenCalledTimes(1);
    expect(props.onAddSkill.mock.calls[0][0]).toBe(
      missingButton?.textContent?.trim(),
    );

    // 搜索策略关键词与五家招聘站入口带目标岗位 / 城市
    expect(document.querySelector('[data-qa="search-strategy"]')).not.toBeNull();
    const links = Array.from(
      document.querySelectorAll<HTMLAnchorElement>(
        'a[href*="zhipin.com"], a[href*="lagou.com"], a[href*="liepin.com"], a[href*="zhaopin.com"], a[href*="51job.com"]',
      ),
    );
    expect(links.length).toBeGreaterThanOrEqual(5);
    expect(
      links.some((link) => link.href.includes("zhipin.com")),
    ).toBe(true);
    expect(links.some((link) => link.href.includes("lagou.com"))).toBe(true);
    expect(
      links.some(
        (link) =>
          link.href.includes(encodeURIComponent("前端工程师")) ||
          link.href.includes("前端工程师"),
      ),
    ).toBe(true);
  });
});
