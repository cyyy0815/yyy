import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSavedJd, saveJd } from "@/lib/jdStorage";
import { createEmptyResume, newId } from "@/lib/types";
import { JdMatcher } from "../JdMatcher";

function resumeWithSkills(skills: string[]) {
  const base = createEmptyResume();
  return {
    ...base,
    intent: { ...base.intent, experience: "3-5年" },
    educations: [
      {
        id: newId(),
        school: "示例大学",
        major: "计算机",
        degree: "本科",
        start: "2018.09",
        end: "2022.06",
        gpa: "",
        ranking: "",
        courses: "",
        honors: "",
      },
    ],
    skills,
  };
}

describe("JdMatcher", () => {
  beforeEach(() => {
    localStorage.clear();
    clearSavedJd();
  });

  afterEach(() => {
    localStorage.clear();
    clearSavedJd();
  });

  it("粘贴 JD 分析匹配度，展示覆盖 / 缺口，并可点击缺口加入简历", () => {
    const onAddSkill = vi.fn();
    render(
      <JdMatcher
        resume={resumeWithSkills(["React", "TypeScript", "HTML", "CSS"])}
        onAddSkill={onAddSkill}
      />,
    );

    const analyze = screen.getByRole("button", { name: "分析匹配度" });
    expect(analyze).toBeDisabled();

    fireEvent.change(screen.getByLabelText("岗位描述 JD"), {
      target: {
        value:
          "岗位职责：负责前端开发，使用 React、TypeScript 构建页面。\n任职要求：3 年以上经验，本科及以上学历，熟悉 Vue 与 Webpack。",
      },
    });
    expect(analyze).not.toBeDisabled();
    fireEvent.click(analyze);

    expect(screen.getByText(/JD 关键词 \d+ 个/)).toBeInTheDocument();
    expect(screen.getByText("简历已覆盖")).toBeInTheDocument();
    expect(screen.getByText("简历未体现")).toBeInTheDocument();

    const missing = document.querySelector('[data-qa="jd-missing"]');
    expect(missing).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "添加技能 Vue" }));
    expect(onAddSkill).toHaveBeenCalledWith("Vue");
  });

  it("没有识别到技能关键词时给出提示", () => {
    render(
      <JdMatcher resume={resumeWithSkills(["React"])} onAddSkill={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("岗位描述 JD"), {
      target: { value: "欢迎加入我们，期待与你共事。" },
    });
    fireEvent.click(screen.getByRole("button", { name: "分析匹配度" }));
    expect(screen.getByText(/没有从这段文字里识别到常见的技能关键词/)).toBeInTheDocument();
  });

  it("读取已保存的当前 JD，清空后移除结果与存储", () => {
    saveJd("熟悉 React 与 TypeScript");
    render(<JdMatcher resume={resumeWithSkills(["React"])} onAddSkill={vi.fn()} />);

    const textarea = screen.getByLabelText("岗位描述 JD") as HTMLTextAreaElement;
    expect(textarea.value).toBe("熟悉 React 与 TypeScript");

    fireEvent.click(screen.getByRole("button", { name: "分析匹配度" }));
    expect(screen.getByText("简历已覆盖")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "清空" }));
    expect(textarea.value).toBe("");
    expect(screen.queryByText("简历已覆盖")).toBeNull();
    expect(localStorage.getItem("resume-workshop:jd")).toBeNull();
  });
});
