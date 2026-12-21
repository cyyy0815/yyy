import puppeteer from "puppeteer-core";

const BASE = process.env.AGENT_UI_BASE ?? "http://localhost:3000";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
page.on("dialog", (d) => d.accept());
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
// keep the plan deterministic: force local fallback (no model call)
await page.setRequestInterception(true);
page.on("request", (request) => {
  if (request.url().includes("/api/ai/status")) {
    request.respond({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ configured: false, model: "stub" }),
    });
    return;
  }
  request.continue();
});
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await new Promise((r) => setTimeout(r, 800));

// jobs tab → create an application with a link
await page.click('nav[aria-label="主功能"] button:nth-of-type(2)');
await new Promise((r) => setTimeout(r, 1800));
await page.evaluate(() => document.querySelector('[data-qa="application-create"]')?.click());
await new Promise((r) => setTimeout(r, 500));
const setValue = async (sel, value) => {
  await page.evaluate(
    (s, v) => {
      const el = document.querySelector(s);
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    sel,
    value,
  );
};
await setValue('[data-qa="application-company"]', "示例科技");
await setValue('[data-qa="application-role"]', "前端工程师");
await setValue('[data-qa="application-url"]', "https://www.zhipin.com/job_detail/test-1.html");
await page.evaluate(() => document.querySelector('[data-qa="application-save"]')?.click());
await new Promise((r) => setTimeout(r, 700));
const existsBoardButton = await page.evaluate(
  () => Boolean(document.querySelector('[data-qa="auto-apply-open"]')),
);
console.log(existsBoardButton ? "FAIL 投递看板仍保留独立自动投递入口" : "PASS 投递看板独立自动投递入口已移除");

// AI workbench tab → start agent
await page.evaluate(() => document.querySelectorAll('nav[aria-label="主功能"] button')[2]?.click());
await new Promise((r) => setTimeout(r, 1800));
await page.evaluate(() => document.querySelector('[data-qa="agent-workbench-start"]')?.click());
await page.waitForSelector('[data-qa="agent-dialog"]', { timeout: 8000 });
await page.waitForFunction(
  () => document.querySelectorAll('[data-qa^="agent-step-"]').length === 5,
  { timeout: 10000 },
);
await new Promise((r) => setTimeout(r, 1200));

const beforeHello = await page.evaluate(() => ({
  steps: [...document.querySelectorAll('[data-qa^="agent-step-"]')].map((el) => el.getAttribute("data-qa")),
  autoApplyDisabled: document.querySelector('[data-qa="agent-run-auto_apply"]')?.disabled,
  analyze: document.querySelector('[data-qa="agent-status-analyze_jd"]')?.textContent,
  extensionHint: document.querySelector('[data-qa="agent-auto-apply-extension"]')?.textContent,
}));
console.log("beforeHello:", JSON.stringify(beforeHello));
console.log(
  beforeHello.steps.includes("agent-step-auto_apply") &&
    beforeHello.steps.length === 5 &&
    beforeHello.autoApplyDisabled === true
    ? "PASS AI 工作流计划包含第 5 步自动投递，扩展未连接时不可执行"
    : "FAIL AI 工作流自动投递步骤",
);

// simulate extension hello + successful auto-apply result
await page.evaluate(() => {
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (data?.source === "resume-workshop" && data.type === "auto-apply-run") {
      window.postMessage(
        {
          source: "resume-workshop-extension",
          type: "auto-apply-result",
          payload: {
            taskId: data.task.taskId,
            status: "submitted",
            message: "已投递成功",
            filled: ["姓名", "手机", "求职信"],
          },
        },
        window.location.origin,
      );
    }
  });
  window.postMessage(
    { source: "resume-workshop-extension", type: "hello", version: "0.3.0" },
    window.location.origin,
  );
});
await new Promise((r) => setTimeout(r, 400));
const afterHello = await page.evaluate(() => ({
  hint: document.querySelector('[data-qa="agent-auto-apply-extension"]')?.textContent,
  autoApplyDisabled: document.querySelector('[data-qa="agent-run-auto_apply"]')?.disabled,
}));
console.log("afterHello:", JSON.stringify(afterHello));
console.log(
  afterHello.hint?.includes("已连接") && afterHello.autoApplyDisabled === false
    ? "PASS 扩展握手后自动投递工具可执行"
    : "FAIL 扩展握手",
);

await page.evaluate(() => document.querySelector('[data-qa="agent-run-auto_apply"]')?.click());
await page.waitForSelector('[data-qa="agent-auto-apply-confirm-panel"]', { timeout: 4000 });
const confirmDefaults = await page.evaluate(() => ({
  hasPanel: Boolean(document.querySelector('[data-qa="agent-auto-apply-confirm-panel"]')),
  autoSubmitChecked: document.querySelector('[data-qa="agent-auto-apply-submit"]')?.checked,
}));
console.log(
  confirmDefaults.hasPanel && confirmDefaults.autoSubmitChecked === false
    ? "PASS 自动投递先展示确认面板，默认不自动提交"
    : "FAIL 自动投递确认面板默认值",
);
await page.evaluate(() => {
  const box = document.querySelector('[data-qa="agent-auto-apply-submit"]');
  if (box && !box.checked) box.click();
});
await new Promise((r) => setTimeout(r, 100));
await page.evaluate(() =>
  document.querySelector('[data-qa="agent-auto-apply-confirm"]')?.click(),
);
await new Promise((r) => setTimeout(r, 1500));
const afterRun = await page.evaluate(() => {
  const stored = JSON.parse(localStorage.getItem("resume-workshop:applications:v1") || "[]");
  const step = document.querySelector('[data-qa="agent-step-auto_apply"]');
  return {
    status: document.querySelector('[data-qa="agent-status-auto_apply"]')?.textContent,
    stepText: step?.innerText.slice(0, 400) || "",
    trace: document.querySelector('[data-qa="agent-trace"]')?.innerText.slice(0, 400) || "",
    storedStatus: stored.map((a) => `${a.company}:${a.status}`),
    summary: document.querySelector('[data-qa="agent-summary"]')?.textContent,
  };
});
console.log("afterRun:", JSON.stringify(afterRun));
console.log(
  afterRun.status === "已完成" &&
    afterRun.stepText.includes("已投递成功") &&
    afterRun.trace.includes("auto_apply") &&
    afterRun.storedStatus.includes("示例科技:applied")
    ? "PASS 自动投递工具成功：轨迹记录 + 投递记录变已投"
    : "FAIL 自动投递工具执行",
);
console.log("errors:", errors.length, errors.slice(0, 3).join(" | "));
await page.screenshot({ path: ".screenshots/ui/agent-auto-apply.png" });
await browser.close();

