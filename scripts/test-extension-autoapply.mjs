import puppeteer from "puppeteer-core";
import { readFileSync } from "node:fs";
import path from "node:path";

const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const source = readFileSync(path.join(process.cwd(), "extension/content-job.js"), "utf8");
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu"],
});

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const profile = {
  name: "林一",
  phone: "13800000000",
  email: "linyi@example.com",
  city: "上海",
  role: "前端工程师",
  summary: "4 年前端经验",
};
const resumeFile = {
  name: "林一-前端工程师.pdf",
  mime: "application/pdf",
  base64: Buffer.from("%PDF-1.4\nfake resume\n").toString("base64"),
};

const formModal = (idRequired = false) => `
  <div role="dialog" aria-modal="true" id="modal">
    <label>姓名 <input id="f-name" required /></label>
    <label>手机号 <input id="f-phone" type="tel" required /></label>
    <label>邮箱 <input id="f-email" type="email" /></label>
    <label>期望城市 <input id="f-city" /></label>
    <label>想对招聘者说的话 <textarea id="f-greeting"></textarea></label>
    <label>身份证号 <input id="f-id" ${idRequired ? "required" : ""} /></label>
    <label>上传简历附件 <input id="f-resume" type="file" accept=".pdf,.docx" /></label>
    <button id="submitApply" type="button">确认投递</button>
  </div>
`;

async function runFixture({ html, task, before }) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (request.url().includes("zhipin.com")) {
      request.respond({ status: 200, contentType: "text/html; charset=utf-8", body: html });
    } else request.continue();
  });
  await page.goto("https://www.zhipin.com/job_detail/qa-auto-apply.html", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    window.__handler = null;
    window.__submitted = 0;
    window.__uploaded = "";
    window.chrome = {
      runtime: { onMessage: { addListener: (fn) => { window.__handler = fn; } } },
    };
  });
  await page.addScriptTag({ content: source });
  if (before) await before(page);
  if (task) {
    const result = await page.evaluate(
      (profileArg, taskArg) =>
        new Promise((resolve) => {
          window.__handler(
            { type: "auto-apply", profile: profileArg, task: taskArg },
            null,
            (response) => resolve(response),
          );
        }),
      profile,
      task,
    );
    await new Promise((r) => setTimeout(r, 300));
    const state = await page.evaluate(() => ({
      submitted: window.__submitted,
      uploaded: window.__uploaded,
      captured: window.__captured || null,
      name: document.getElementById("f-name")?.value ?? "",
      greeting: document.getElementById("f-greeting")?.value ?? "",
      id: document.getElementById("f-id")?.value ?? "",
      body: document.body.innerText.slice(0, 400),
    }));
    await page.close();
    return { result, state };
  }
  return { page };
}

const baseJobPage = (extra = "") => `<!doctype html><html><head><meta charset="utf-8"><title>前端工程师 - 示例科技</title></head><body>
  <header><a href="/login">登录</a><a href="/register">注册</a></header>
  <h1>前端工程师</h1><p>示例科技 · 上海</p><div class="job-detail">负责 React 前端开发，熟悉 TypeScript 与工程化。</div>
  ${extra}
</body></html>`;

// 1. Start apply → modal form fill → attach resume → submit → success
{
  const html = baseJobPage(`
    <button id="applyBtn">立即沟通</button>
    <script>
      document.getElementById("applyBtn").addEventListener("click", () => {
        document.getElementById("applyBtn").remove();
        document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(formModal(false))});
        document.getElementById("submitApply").addEventListener("click", () => {
          window.__submitted += 1;
          window.__captured = {
            name: document.getElementById("f-name").value,
            greeting: document.getElementById("f-greeting").value,
            id: document.getElementById("f-id").value,
          };
          document.getElementById("modal").remove();
          document.body.insertAdjacentHTML("beforeend", "<p>投递成功，请等待回复</p>");
        });
        document.getElementById("f-resume").addEventListener("change", (e) => {
          window.__uploaded = e.target.files[0]?.name || "";
        });
      });
    </script>`);
  const task = {
    taskId: "t1",
    url: "https://www.zhipin.com/job_detail/qa-auto-apply.html",
    greeting: "您好，我是林一，对前端工程师岗位很感兴趣。",
    autoSubmit: true,
    resumeFile,
    phase: "start",
  };
  const { result, state } = await runFixture({ html, task });
  check(
    "自动投递：点击入口、填表、上传附件并提交成功",
    result?.status === "submitted" &&
      state.submitted === 1 &&
      state.captured?.name === "林一" &&
      state.captured?.greeting.includes("林一") &&
      state.uploaded === resumeFile.name &&
      state.captured?.id === "",
    JSON.stringify({ result, state }),
  );
}

// 2. autoSubmit=false → fills but does not click submit
{
  const html = baseJobPage(`
    <button id="applyBtn">立即投递</button>
    <script>
      document.getElementById("applyBtn").addEventListener("click", () => {
        document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(formModal(false))});
        document.getElementById("submitApply").addEventListener("click", () => { window.__submitted += 1; });
      });
    </script>`);
  const task = {
    taskId: "t2",
    url: "https://www.zhipin.com/job_detail/qa-auto-apply.html",
    greeting: "您好",
    autoSubmit: false,
    resumeFile: null,
    phase: "start",
  };
  const { result, state } = await runFixture({ html, task });
  check(
    "自动投递：关闭自动提交时只填表不点击提交",
    result?.status === "needs_user" &&
      state.submitted === 0 &&
      state.name === "林一" &&
      result?.message.includes("未勾选自动提交"),
    JSON.stringify({ result, state }),
  );
}

// 3. Sensitive required field left empty → needs_user, never fills ID
{
  const html = baseJobPage(`
    <button id="applyBtn">立即投递</button>
    <script>
      document.getElementById("applyBtn").addEventListener("click", () => {
        document.body.insertAdjacentHTML("beforeend", ${JSON.stringify(formModal(true))});
        document.getElementById("submitApply").addEventListener("click", () => { window.__submitted += 1; });
      });
    </script>`);
  const task = {
    taskId: "t3",
    url: "https://www.zhipin.com/job_detail/qa-auto-apply.html",
    greeting: "您好",
    autoSubmit: true,
    resumeFile: null,
    phase: "start",
  };
  const { result, state } = await runFixture({ html, task });
  check(
    "自动投递：必填敏感项未填时暂停并交给人工",
    result?.status === "needs_user" &&
      state.submitted === 0 &&
      state.id === "" &&
      result?.message.includes("必填项"),
    JSON.stringify({ result, state }),
  );
}

// 4. Captcha/login block → needs_user without clicking
{
  const html = baseJobPage(`
    <div class="slide-verify">请完成滑动验证</div>
    <button id="applyBtn">立即投递</button>`);
  const task = {
    taskId: "t4",
    url: "https://www.zhipin.com/job_detail/qa-auto-apply.html",
    greeting: "您好",
    autoSubmit: true,
    resumeFile: null,
    phase: "start",
  };
  const { result, state } = await runFixture({ html, task });
  check(
    "自动投递：验证码/登录拦截时暂停",
    result?.status === "needs_user" && state.submitted === 0 && result?.message.includes("验证"),
    JSON.stringify({ result }),
  );
}

// 5. No apply entry or form → needs_user
{
  const html = baseJobPage("");
  const task = {
    taskId: "t5",
    url: "https://www.zhipin.com/job_detail/qa-auto-apply.html",
    greeting: "您好",
    autoSubmit: true,
    resumeFile: null,
    phase: "start",
  };
  const { result } = await runFixture({ html, task });
  check(
    "自动投递：找不到投递入口或表单时给出明确提示",
    result?.status === "needs_user" && result?.message.includes("没有找到投递入口"),
    JSON.stringify({ result }),
  );
}

await browser.close();
const failed = results.filter((item) => !item.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exitCode = 1;
