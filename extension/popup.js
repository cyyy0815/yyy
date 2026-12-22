const $ = (id) => document.getElementById(id);

const fields = {
  company: $("company"),
  role: $("role"),
  jd: $("jd"),
};

/** 当前抓取的岗位页地址；发送给应用后成为投递记录的 applyUrl。 */
let capturedUrl = "";

function safeHttpUrl(value) {
  if (typeof value !== "string") return "";
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.href;
  } catch {
    return "";
  }
}

function setStatus(text) {
  $("status").textContent = text;
}

function setResult(text, tone = "") {
  const node = $("result");
  node.textContent = text;
  node.dataset.tone = tone;
}

async function refreshAppStatus() {
  const node = $("appStatus");
  if (!node) return;
  let info = null;
  try {
    info = await chrome.runtime.sendMessage({ type: "get-app-status" });
  } catch {
    info = null;
  }
  if (!info || !info.ok) {
    node.textContent = "无法检查应用页面状态";
    node.dataset.tone = "";
    return;
  }
  if (!info.permissionGranted) {
    node.textContent = "尚未授权访问当前应用地址：点「保存」并按提示授权";
    node.dataset.tone = "error";
    return;
  }
  if (info.appTabOpen) {
    node.textContent = `简历工坊页面已打开：${info.appUrl}`;
    node.dataset.tone = "ok";
  } else {
    node.textContent = `简历工坊页面未打开（${info.appUrl}），发送岗位时会自动打开`;
    node.dataset.tone = "";
  }
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function scan() {
  setStatus("正在读取当前页面…");
  const tab = await activeTab();
  if (!tab || !tab.id) {
    setStatus("没有可用的标签页");
    return;
  }

  let response = null;
  try {
    response = await chrome.tabs.sendMessage(tab.id, { type: "extract" });
  } catch {
    response = null;
  }

  if (!response || !response.ok) {
    capturedUrl = safeHttpUrl(tab.url);
    setStatus("当前页面不受支持：可以直接粘贴 JD 后发送");
    return;
  }

  const lead = response.lead || {};
  capturedUrl = safeHttpUrl(lead.url) || safeHttpUrl(tab.url);
  fields.company.value = lead.company || "";
  fields.role.value = lead.role || "";
  fields.jd.value = lead.jd || "";

  const pageKind = response.pageKind;
  if (pageKind && pageKind.cardCount > 1 && !pageKind.isDetailUrl) {
    // 列表页上抓到的只是第一个职位，必须提示，否则会投错岗位
    setStatus(
      `当前页面有 ${pageKind.cardCount} 个职位，抓到的是第一个——请打开单个职位详情再抓`,
    );
    setResult("列表页抓取不可靠，建议点进具体职位", "error");
    return;
  }

  setStatus(
    lead.jd ? "已抓取，确认无误后发送" : "没有抓到 JD，请在下面粘贴",
  );
}

async function send() {
  let url = capturedUrl;
  if (!url) {
    const tab = await activeTab();
    url = safeHttpUrl(tab && tab.url);
  }
  const lead = {
    company: fields.company.value.trim(),
    role: fields.role.value.trim(),
    jd: fields.jd.value.trim(),
    ...(url ? { url } : {}),
  };
  if (!lead.jd) {
    setResult("JD 不能为空", "error");
    return;
  }

  $("send").disabled = true;
  setResult("发送中…");
  let response = null;
  try {
    response = await chrome.runtime.sendMessage({ type: "send-lead", lead });
  } catch {
    response = null;
  }
  $("send").disabled = false;

  if (response && response.ok) {
    setResult("已发送，回到简历工坊确认导入即可", "ok");
    setStatus("已发送");
  } else {
    setResult(
      (response && response.error) || "发送失败：确认简历工坊页面已打开",
      "error",
    );
  }
}

document.getElementById("send").addEventListener("click", send);
document.getElementById("rescan").addEventListener("click", scan);

document.getElementById("fill").addEventListener("click", async () => {
  const tab = await activeTab();
  if (!tab || !tab.id) {
    setResult("没有可用的标签页", "error");
    return;
  }
  setResult("正在填充当前页面…");
  let response = null;
  try {
    response = await chrome.runtime.sendMessage({
      type: "autofill",
      tabId: tab.id,
    });
  } catch {
    response = null;
  }

  if (response && response.ok) {
    const missing = response.missing && response.missing.length
      ? `；未找到：${response.missing.join("、")}`
      : "";
    setResult(`已填写：${response.filled.join("、")}${missing}`, "ok");
  } else {
    setResult((response && response.error) || "填充失败", "error");
  }
});

let lastDiagnosis = null;

document.getElementById("diagnose").addEventListener("click", async () => {
  const tab = await activeTab();
  if (!tab || !tab.id) {
    setResult("没有可用的标签页", "error");
    return;
  }

  let report = null;
  try {
    report = await chrome.tabs.sendMessage(tab.id, { type: "diagnose" });
  } catch {
    report = null;
  }
  if (!report || !report.ok) {
    setResult("当前页面没有诊断脚本：确认是支持的站点且扩展已启用", "error");
    return;
  }

  const sources = report.trace.sources;
  const hits = report.selectorHits
    .filter((item) => item.count > 0)
    .map((item) => `${item.selector}(${item.count})`);
  const lines = [
    `站点：${report.trace.host}${report.trace.hasRule ? "" : "（未配置规则）"}`,
    `岗位：${report.lead.role || "（空）"} ← ${sources.role || "无"}`,
    `公司：${report.lead.company || "（空）"} ← ${sources.company || "无"}`,
    `JD：${report.lead.jdLength} 字 ← ${sources.jd || "无"}`,
    `JSON-LD：${report.trace.jsonLd ? "有" : "无"}`,
    `命中选择器：${hits.join("、") || "无"}`,
    `标题：${report.headings.join(" / ") || "无"}`,
  ];

  const pre = $("diag");
  pre.textContent = lines.join("\n");
  pre.hidden = false;
  $("diagActions").hidden = false;
  lastDiagnosis = report;
  setResult("诊断完成，可复制结果", "ok");
});

document.getElementById("copyDiag").addEventListener("click", async () => {
  if (!lastDiagnosis) return;
  try {
    await navigator.clipboard.writeText(JSON.stringify(lastDiagnosis, null, 2));
    setResult("诊断结果已复制", "ok");
  } catch {
    setResult("复制失败，请手动选中", "error");
  }
});

document.getElementById("copy").addEventListener("click", async () => {
  const text = fields.jd.value.trim();
  if (!text) {
    setResult("JD 为空", "error");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    setResult("JD 已复制", "ok");
  } catch {
    setResult("复制失败，请手动选中", "error");
  }
});

document.getElementById("saveUrl").addEventListener("click", async () => {
  const raw = $("appUrl").value.trim();
  const url = raw.replace(/\/+$/, "");
  let pattern = "";
  if (url) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("protocol");
      }
      // Chrome 匹配模式不能写端口，授权与注入会覆盖该主机的全部端口。
      pattern = `${parsed.protocol}//${parsed.hostname}/*`;
    } catch {
      setResult("应用地址格式不正确，例如 http://localhost:3000", "error");
      return;
    }
  }

  if (pattern) {
    let granted = false;
    try {
      granted = await chrome.permissions.request({ origins: [pattern] });
    } catch {
      granted = false;
    }
    if (!granted) {
      setResult(
        "未授予该域名的访问权限：发送岗位与自动投递需要扩展能访问这个地址",
        "error",
      );
      return;
    }
  }

  await chrome.runtime.sendMessage({ type: "set-app-url", url });
  const saved = await chrome.runtime.sendMessage({ type: "get-app-url" });
  $("appUrl").value = saved || url || "http://localhost:3000";
  setResult("应用地址已保存，刷新简历工坊页面后生效", "ok");
  await refreshAppStatus();
});

(async () => {
  const appUrl = await chrome.runtime.sendMessage({ type: "get-app-url" });
  $("appUrl").value = appUrl;
  await refreshAppStatus();
  await scan();
})();
