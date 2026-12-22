import { describe, expect, it } from "vitest";
import { safeApplicationUrl } from "../applications";
import {
  createDemoApplications,
  DEMO_JOBS,
} from "../demoScenario";

describe("demoScenario", () => {
  it("每个演示岗位都带可用的岗位链接", () => {
    expect(DEMO_JOBS).toHaveLength(6);
    for (const job of DEMO_JOBS) {
      expect(safeApplicationUrl(job.url)).toBe(job.url);
    }
    const urls = DEMO_JOBS.map((job) => job.url);
    expect(new Set(urls).size).toBe(DEMO_JOBS.length);
  });

  it("载入演示场景时把岗位链接写入 applyUrl 与备注", () => {
    const applications = createDemoApplications(1000);
    expect(applications).toHaveLength(DEMO_JOBS.length);
    applications.forEach((application, index) => {
      const url = DEMO_JOBS[index].url;
      expect(application.applyUrl).toBe(url);
      expect(application.note).toContain(url);
    });
  });
});
