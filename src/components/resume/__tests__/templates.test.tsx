import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createSampleResume } from "@/lib/defaultResume";
import { TEMPLATE_IDS } from "@/lib/types";
import { ResumePaper } from "../templates";

describe("ResumePaper 模板按需加载", () => {
  it.each(TEMPLATE_IDS)("模板 %s 加载后渲染出 .resume-paper", async (template) => {
    const { container } = render(
      <ResumePaper resume={createSampleResume()} template={template} />,
    );

    await waitFor(() => {
      expect(container.querySelector(".resume-paper")).not.toBeNull();
    });
    expect(container.querySelector(".resume-paper")?.textContent).toContain("林一");
  });
});
