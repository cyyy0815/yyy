/**
 * 运行在「简历工坊」页面里的桥。
 * - lead：扩展把抓到的岗位发进来（页面用 postMessage 接）
 * - profile：扩展来取一份最小档案，用于在招聘网站上填表
 * - ping / auto-apply-run：页面 ↔ 扩展的自动投递请求与结果
 *
 * 档案只从本页 localStorage 读取、只回给扩展的 background，不落扩展存储。
 */
const EXTENSION_VERSION = "0.3.0";

function readProfile() {
  try {
    const raw = window.localStorage.getItem("resume-workshop:v1");
    if (!raw) return null;
    const resume = JSON.parse(raw);
    if (!resume || typeof resume !== "object") return null;
    const basic = resume.basic || {};
    const intent = resume.intent || {};
    const profile = {
      name: String(basic.name || "").trim(),
      phone: String(basic.phone || "").trim(),
      email: String(basic.email || "").trim(),
      city: String(intent.targetCity || basic.city || "").trim(),
      role: String(intent.targetRole || basic.headline || "").trim(),
      summary: String(basic.summary || "").trim(),
    };
    return Object.values(profile).some(Boolean) ? profile : null;
  } catch {
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  if (message.type === "lead") {
    window.postMessage(
      {
        source: "resume-workshop-extension",
        type: "lead",
        payload: message.lead,
      },
      window.location.origin,
    );
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === "profile") {
    const profile = readProfile();
    sendResponse(
      profile
        ? { ok: true, profile }
        : { ok: false, error: "简历里还没有可填写的姓名 / 联系方式" },
    );
    return false;
  }

  return false;
});

// 页面 → 扩展：自动投递批次由页面排队，扩展逐条执行并回传结果。
window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== "resume-workshop") return;

  if (data.type === "ping") {
    window.postMessage(
      {
        source: "resume-workshop-extension",
        type: "hello",
        version: EXTENSION_VERSION,
      },
      window.location.origin,
    );
    return;
  }

  if (data.type !== "auto-apply-run") return;
  const task = data.task;
  if (!task || typeof task !== "object") return;

  const reply = (payload) => {
    window.postMessage(
      {
        source: "resume-workshop-extension",
        type: "auto-apply-result",
        payload,
      },
      window.location.origin,
    );
  };

  try {
    chrome.runtime.sendMessage({ type: "auto-apply-run", task }, (response) => {
      const error = chrome.runtime.lastError;
      if (!response) {
        reply({
          taskId: String(task.taskId || ""),
          status: "failed",
          message: error ? `扩展后台没有响应：${error.message}` : "扩展没有返回结果",
        });
        return;
      }
      reply(response);
    });
  } catch (error) {
    reply({
      taskId: String(task.taskId || ""),
      status: "failed",
      message: `扩展不可用：${(error && error.message) || "未知错误"}`,
    });
  }
});
