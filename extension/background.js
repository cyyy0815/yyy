/**
 * 后台：把岗位投递给「简历工坊」页面。
 *
 * 不保存岗位内容，只做一个搬运工：
 * popup → background → app 页面里的 content script（再 postMessage 给页面）。
 */
const DEFAULT_APP_URL = "http://localhost:3000";
const DELIVER_ATTEMPTS = 12;
const DELIVER_INTERVAL_MS = 400;
const APP_SCRIPT_ID = "resume-workshop-app";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const AUTO_APPLY_HOSTS = [
  "www.zhipin.com",
  "www.lagou.com",
  "www.liepin.com",
  "www.zhaopin.com",
  "sou.zhaopin.com",
  "we.51job.com",
  "jobs.51job.com",
];
// 批量自动投递复用一个岗位标签页，避免一次打开几十个标签。
// 同时写入 storage.session：MV3 service worker 空闲休眠重启后仍能复用原标签页。
const APPLY_TAB_KEY = "applyTabId";
let applyTabId = null;

async function loadApplyTabId() {
  if (applyTabId !== null) return applyTabId;
  try {
    const stored = await chrome.storage.session.get(APPLY_TAB_KEY);
    applyTabId =
      typeof stored[APPLY_TAB_KEY] === "number" ? stored[APPLY_TAB_KEY] : null;
  } catch {
    applyTabId = null;
  }
  return applyTabId;
}

async function saveApplyTabId(id) {
  applyTabId = id;
  try {
    await chrome.storage.session.set({ [APPLY_TAB_KEY]: id });
  } catch {
    // storage.session 不可用时只保留内存值。
  }
}

async function clearApplyTabId() {
  applyTabId = null;
  try {
    await chrome.storage.session.remove(APPLY_TAB_KEY);
  } catch {
    // ignore
  }
}

async function getAppUrl() {
  const { appUrl } = await chrome.storage.local.get("appUrl");
  return (appUrl || DEFAULT_APP_URL).replace(/\/+$/, "");
}

/** 只比较协议 + 主机 + 端口，避免 `http://localhost:3000.evil.com` 这类前缀绕过。 */
function parseOrigin(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

function sameOrigin(value, appUrl) {
  const origin = parseOrigin(value);
  return Boolean(origin) && origin === parseOrigin(appUrl);
}

/** 静态 content_scripts 覆盖的地址；这些地址无需动态注册（重复注入会注册两份监听）。 */
function isStaticAppOrigin(appUrl) {
  try {
    const url = new URL(appUrl);
    return (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.origin === "https://yyy-sandy.vercel.app"
    );
  } catch {
    return false;
  }
}

/** Chrome 匹配模式不接受端口号，http/https 匹配模式会覆盖该主机的所有端口。 */
function appOriginPattern(appUrl) {
  try {
    const url = new URL(appUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return `${url.protocol}//${url.hostname}/*`;
  } catch {
    return "";
  }
}

async function removeDynamicAppScript() {
  if (!chrome.scripting) return;
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [APP_SCRIPT_ID] });
  } catch {
    // 没有注册过时忽略。
  }
}

/**
 * 自定义部署域名（Docker / 自有服务器 / Cloudflare Tunnel 等）不在 manifest 的静态
 * content_scripts 里：用户保存应用地址并授权该域名后，在这里动态注册脚本。
 */
async function ensureAppContentScript(appUrl) {
  if (!chrome.scripting || !chrome.permissions) return;
  if (isStaticAppOrigin(appUrl)) {
    await removeDynamicAppScript();
    return;
  }
  const pattern = appOriginPattern(appUrl);
  if (!pattern) return;
  try {
    const granted = await chrome.permissions.contains({ origins: [pattern] });
    if (!granted) return;
    const script = {
      id: APP_SCRIPT_ID,
      matches: [pattern],
      js: ["content-app.js"],
      runAt: "document_idle",
      persistAcrossSessions: true,
    };
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [APP_SCRIPT_ID],
    });
    if (existing.length > 0) {
      await chrome.scripting.updateContentScripts([script]);
    } else {
      await chrome.scripting.registerContentScripts([script]);
    }
  } catch {
    // 扩展 API 不可用或注册失败时忽略：静态域名与其它功能不受影响。
  }
}

async function findAppTab(appUrl) {
  const tabs = await chrome.tabs.query({});
  return (
    tabs.find((tab) => tab.url && sameOrigin(tab.url, appUrl)) ?? null
  );
}

async function waitForTabComplete(tabId, timeoutMs = 15000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete") return true;
    } catch {
      return false;
    }
    await sleep(300);
  }
  return false;
}

async function deliver(tabId, lead) {
  for (let attempt = 0; attempt < DELIVER_ATTEMPTS; attempt += 1) {
    try {
      const response = await chrome.tabs.sendMessage(tabId, {
        type: "lead",
        lead,
      });
      if (response && response.ok) return true;
    } catch {
      // content script 还没注入（页面刚打开）时继续重试
    }
    await sleep(DELIVER_INTERVAL_MS);
  }
  return false;
}

async function sendToApp(lead) {
  if (!lead || typeof lead.jd !== "string" || !lead.jd.trim()) {
    return { ok: false, error: "没有可发送的岗位内容" };
  }

  const appUrl = await getAppUrl();
  let tab = await findAppTab(appUrl);
  let created = false;

  if (!tab) {
    tab = await chrome.tabs.create({ url: appUrl, active: true });
    created = true;
  } else {
    await chrome.tabs.update(tab.id, { active: true });
  }

  if (created) {
    await waitForTabComplete(tab.id);
  }

  const ok = await deliver(tab.id, lead);
  return ok
    ? { ok: true }
    : {
        ok: false,
        error: "没能连上简历工坊页面：确认应用已打开、地址一致，然后重试",
      };
}

async function fillActiveTab(tabId) {
  const appUrl = await getAppUrl();
  const appTab = await findAppTab(appUrl);
  if (!appTab) {
    return {
      ok: false,
      error: "先打开简历工坊页面，扩展要从那里读取姓名与联系方式",
    };
  }

  let profileResponse = null;
  try {
    profileResponse = await chrome.tabs.sendMessage(appTab.id, {
      type: "profile",
    });
  } catch {
    return { ok: false, error: "没能从简历工坊读取档案：刷新应用页后重试" };
  }

  if (!profileResponse || !profileResponse.ok || !profileResponse.profile) {
    return {
      ok: false,
      error: (profileResponse && profileResponse.error) || "没有可填写的档案",
    };
  }

  try {
    return await chrome.tabs.sendMessage(tabId, {
      type: "fill",
      profile: profileResponse.profile,
    });
  } catch {
    return { ok: false, error: "当前标签页不支持填表（可能不是投递表单）" };
  }
}

function autoApplyFail(taskId, status, message) {
  return { ok: false, taskId: taskId || "", status, message, filled: [], trace: [] };
}

async function readProfileFromApp() {
  const appUrl = await getAppUrl();
  const appTab = await findAppTab(appUrl);
  if (!appTab) {
    return { ok: false, error: "先打开简历工坊页面，扩展要从那里读取姓名与联系方式" };
  }
  try {
    const response = await chrome.tabs.sendMessage(appTab.id, { type: "profile" });
    if (response && response.ok && response.profile) return response;
    return { ok: false, error: (response && response.error) || "简历里还没有可填写的姓名 / 联系方式" };
  } catch {
    return { ok: false, error: "没能从简历工坊读取档案：刷新应用页后重试" };
  }
}

async function pingAutoApplyScript(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { type: "auto-apply-ping" });
    return Boolean(response && response.ok);
  } catch {
    return false;
  }
}

async function waitForAutoApplyScript(tabId, timeoutMs = 12000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await pingAutoApplyScript(tabId)) return true;
    await sleep(400);
  }
  return false;
}

async function ensureApplyTab(url) {
  const existingId = await loadApplyTabId();
  if (existingId !== null) {
    try {
      const tab = await chrome.tabs.get(existingId);
      await chrome.tabs.update(tab.id, { url, active: true });
      return tab.id;
    } catch {
      await clearApplyTabId();
    }
  }
  const tab = await chrome.tabs.create({ url, active: true });
  await saveApplyTabId(tab.id);
  return tab.id;
}

async function runAutoApplyTask(task) {
  const taskId = task && typeof task.taskId === "string" ? task.taskId.slice(0, 120) : "";
  if (!task || typeof task.url !== "string") {
    return autoApplyFail(taskId, "failed", "任务缺少岗位链接");
  }
  let target = null;
  try {
    target = new URL(task.url);
  } catch {
    return autoApplyFail(taskId, "failed", "岗位链接格式不正确");
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return autoApplyFail(taskId, "failed", "岗位链接格式不正确");
  }
  if (!AUTO_APPLY_HOSTS.includes(target.hostname)) {
    return autoApplyFail(
      taskId,
      "unsupported",
      "该站点尚未适配自动投递，可直接打开链接手动投递",
    );
  }

  const profile = await readProfileFromApp();
  if (!profile.ok) return autoApplyFail(taskId, "failed", profile.error);

  const tabId = await ensureApplyTab(target.href);
  await waitForTabComplete(tabId, 25000);
  if (!(await waitForAutoApplyScript(tabId))) {
    return autoApplyFail(taskId, "failed", "岗位页没有加载扩展脚本（刷新扩展后重试）");
  }

  const payload = {
    type: "auto-apply",
    profile: profile.profile,
    task: { ...task, taskId, url: target.href },
  };
  let response = null;
  try {
    response = await chrome.tabs.sendMessage(tabId, {
      ...payload,
      task: { ...payload.task, phase: "start" },
    });
  } catch {
    response = null;
  }
  if (response && typeof response === "object") {
    return { ...response, taskId: response.taskId || taskId };
  }

  // 点击投递入口后页面可能跳转：等新文档加载完，接着填表/提交，不重复点击投递入口。
  await waitForTabComplete(tabId, 25000);
  if (!(await waitForAutoApplyScript(tabId, 12000))) {
    return autoApplyFail(taskId, "failed", "投递入口跳转后页面没有加载扩展脚本");
  }
  try {
    response = await chrome.tabs.sendMessage(tabId, {
      ...payload,
      task: { ...payload.task, phase: "continue" },
    });
  } catch {
    return autoApplyFail(taskId, "failed", "投递页跳转后没能完成自动填表");
  }
  if (!response || typeof response !== "object") {
    return autoApplyFail(taskId, "failed", "岗位页没有返回自动投递结果");
  }
  return { ...response, taskId: response.taskId || taskId };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "autofill") {
    fillActiveTab(message.tabId).then(sendResponse);
    return true; // 异步响应
  }

  if (message?.type === "send-lead") {
    sendToApp(message.lead).then(sendResponse);
    return true; // 异步响应
  }

  if (message?.type === "get-app-url") {
    getAppUrl().then(sendResponse);
    return true;
  }

  if (message?.type === "get-app-status") {
    (async () => {
      const appUrl = await getAppUrl();
      let appTabOpen = false;
      try {
        appTabOpen = Boolean(await findAppTab(appUrl));
      } catch {
        appTabOpen = false;
      }
      let permissionGranted = true;
      if (chrome.permissions && !isStaticAppOrigin(appUrl)) {
        const pattern = appOriginPattern(appUrl);
        try {
          permissionGranted = pattern
            ? await chrome.permissions.contains({ origins: [pattern] })
            : false;
        } catch {
          permissionGranted = false;
        }
      }
      return { ok: true, appUrl, appTabOpen, permissionGranted };
    })().then(sendResponse);
    return true;
  }

  if (message?.type === "set-app-url") {
    const url = typeof message.url === "string" ? message.url.trim() : "";
    const next = url || DEFAULT_APP_URL;
    chrome.storage.local
      .set({ appUrl: next })
      .then(async () => {
        await ensureAppContentScript(next);
        sendResponse({ ok: true });
      });
    return true;
  }

  if (message?.type === "auto-apply-run") {
    (async () => {
      const appUrl = await getAppUrl();
      const senderUrl = sender && sender.tab && sender.tab.url;
      if (!senderUrl || !sameOrigin(senderUrl, appUrl)) {
        return autoApplyFail(
          (message.task && message.task.taskId) || "",
          "failed",
          "只能从简历工坊页面发起自动投递",
        );
      }
      return runAutoApplyTask(message.task);
    })().then(sendResponse);
    return true;
  }

  return false;
});

// 扩展更新或浏览器重启后，按已保存的应用地址恢复动态内容脚本。
chrome.runtime.onInstalled.addListener(() => {
  getAppUrl().then(ensureAppContentScript);
});
chrome.runtime.onStartup.addListener(() => {
  getAppUrl().then(ensureAppContentScript);
});
