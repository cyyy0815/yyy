/**
 * 招聘网站侧的提取脚本：尽力从页面抓「公司 / 岗位 / JD」。
 *
 * 各平台 DOM 经常改，所以这里是「多候选选择器 + JSON-LD + 通用兜底」三层：
 * 抓不到就让用户在弹出的面板里改，宁可少抓也不要抓错。
 */
const MAX_JD_CHARS = 8000;

const SITE_RULES = {
  "www.zhipin.com": {
    role: [".job-banner .name h1", ".job-name", ".job-banner h1", "h1"],
    // 注意：不要用 .company-name —— 详情页里它命中的是「相似职位」卡片的公司，
    // 真实公司名在 <title> 的「岗位招聘_公司名招聘-BOSS直聘」里。
    company: [
      ".company-info .name",
      ".job-banner .company-info a",
      ".sider-company .name",
    ],
    jd: [
      ".job-sec-text",
      ".job-detail-section",
      ".job-detail .text",
      ".job-detail",
    ],
  },
  "www.lagou.com": {
    role: [".position-head .name", ".position-name", "h1"],
    company: [".company", ".company-name", ".job_company .name"],
    jd: [".job_bt", ".job-detail", ".position-content"],
  },
  "www.liepin.com": {
    role: [".name-box .name", ".job-title", "h1"],
    // .company-name 在详情页有 26 处（推荐企业），不能用来取当前公司
    company: [".company-info .name", ".company-box .name"],
    jd: [".job-intro-container", ".describtion", ".job-description"],
  },
  // 智联新版详情页：标题在 summary-planes__title，公司名是 companydetail 链接，
  // 正文没有稳定的类名，交给下面的「按标题文字找正文」兜底。
  "www.zhaopin.com": {
    role: [".summary-planes__title", ".summary-plane__title", ".job-title", "h1"],
    company: ['a[href*="/companydetail/"]', ".company-name"],
    jd: [".descript__detail", ".job-detail"],
  },
  "sou.zhaopin.com": {
    role: [".summary-planes__title", ".summary-plane__title", ".job-title", "h1"],
    company: ['a[href*="/companydetail/"]', ".company-name"],
    jd: [".descript__detail", ".job-detail"],
  },
  "we.51job.com": {
    role: [".tHeader h1", ".job-title", "h1"],
    company: [".cname", ".company-name"],
    jd: [".job_msg", ".job-detail", ".bmsg"],
  },
  "jobs.51job.com": {
    role: [".tHeader h1", ".job-title", "h1"],
    company: [".cname", ".company-name"],
    jd: [".job_msg", ".job-detail", ".bmsg"],
  },
};

function textOf(node) {
  return node ? (node.innerText || node.textContent || "").trim() : "";
}

function firstText(selectors) {
  if (!Array.isArray(selectors)) return "";
  for (const selector of selectors) {
    try {
      const value = textOf(document.querySelector(selector));
      if (value) return value;
    } catch {
      // 选择器写错不影响其它候选
    }
  }
  return "";
}

function metaContent(names) {
  for (const name of names) {
    const node = document.querySelector(
      `meta[property="${name}"], meta[name="${name}"]`,
    );
    const value = node ? (node.getAttribute("content") || "").trim() : "";
    if (value) return value;
  }
  return "";
}

function clean(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fromJsonLd() {
  const nodes = Array.from(
    document.querySelectorAll('script[type="application/ld+json"]'),
  );
  for (const node of nodes) {
    let parsed;
    try {
      parsed = JSON.parse(node.textContent || "null");
    } catch {
      continue;
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of items) {
      const type = item && item["@type"];
      const isJobPosting =
        type === "JobPosting" ||
        (Array.isArray(type) && type.includes("JobPosting"));
      if (!isJobPosting) continue;
      const description = String(item.description || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      return {
        company: clean(item.hiringOrganization && item.hiringOrganization.name),
        role: clean(item.title),
        jd: clean(description),
      };
    }
  }
  return null;
}

const DESC_HEADING = /职位描述|岗位职责|工作内容|工作职责|职位详情|岗位说明/;

/**
 * 按「职位描述」这类标题文字定位正文：平台改版时类名会变，标题文案通常不变。
 * 从标题往上找 3 层，取第一个比标题多出一大段文字的容器，再去掉标题本身。
 */
function extractByHeading() {
  const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, div"));
  const heading = headings.find((node) => {
    const text = textOf(node);
    return text.length > 0 && text.length <= 12 && DESC_HEADING.test(text);
  });
  if (!heading) return "";

  let container = heading.parentElement;
  for (let depth = 0; depth < 3 && container; depth += 1) {
    const text = textOf(container);
    if (text.length > textOf(heading).length + 80) {
      return text.replace(textOf(heading), "").trim();
    }
    container = container.parentElement;
  }
  return "";
}

// 链接文案是这些通用词时不能当公司名（BOSS 列表卡片上就有“公司”这种占位）
const GENERIC_COMPANY_LABELS =
  /^(公司|企业|公司主页|查看公司|更多|首页|全部|招聘|公司介绍|企业主页|查看详情|立即沟通)$/;

/** 公司名兜底：详情页里指向公司主页的链接文案通常就是公司全称。 */
function extractCompanyFromLink() {
  const anchors = Array.from(
    document.querySelectorAll(
      'a[href*="/companydetail/"], a[href*="/company/"], a[href*="/gongsi/"]',
    ),
  );
  for (const anchor of anchors) {
    const text = textOf(anchor).split("\n")[0].trim();
    if (text.length < 2 || text.length > 60) continue;
    if (GENERIC_COMPANY_LABELS.test(text)) continue;
    return text;
  }
  return "";
}

/**
 * 公司名校验：列表卡片的「职位名 + 薪资」很容易被当成公司名，
 * 这里挡掉换行、薪资、占位词这类明显不是公司全称的值。
 */
function isLikelyCompany(value) {
  const text = String(value || "").trim();
  if (text.length < 2 || text.length > 40) return false;
  if (text.includes("\n")) return false;
  if (/元\/天|元\/月|K\/月|薪|面议|\d+\s*人|急招/.test(text)) return false;
  if (GENERIC_COMPANY_LABELS.test(text)) return false;
  return true;
}

/** 公司名兜底：BOSS / 智联的标题里都带公司全称，格式「岗位招聘_公司名招聘-站点」。 */
function companyFromTitle() {
  const title = (document.title || "").trim();
  const parts = title
    .split(/[_|]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return "";
  const candidate = parts[1]
    .replace(/[-–—]\s*(BOSS直聘|智联招聘|前程无忧|猎聘|拉勾).*$/i, "")
    .replace(/招聘.*$/, "")
    .replace(/^[「【\[]+|[」】\]]+$/g, "")
    .trim();
  if (/^(BOSS直聘|智联招聘|前程无忧|猎聘|拉勾|51job|智联)$/i.test(candidate)) {
    return "";
  }
  return isLikelyCompany(candidate) ? candidate : "";
}

/** 逐个选择器试，命中且通过校验才算数。 */
function pickCompany(selectors, prefix) {
  for (const selector of selectors || []) {
    const value = textOf(document.querySelector(selector)).trim();
    if (isLikelyCompany(value)) return { value, source: `${prefix}:${selector}` };
  }
  return { value: "", source: "" };
}

/** 从标签页标题里取岗位名：「青口物流装卸招聘」_BOSS直聘 → 青口物流装卸 */
function roleFromTitle() {
  const title = (document.title || "").trim();
  if (!title) return "";
  const cleaned = title
    .replace(/[_\-|]\s*(BOSS直聘|拉勾|猎聘|智联招聘|前程无忧|zhipin|lagou|liepin).*$/i, "")
    .replace(/^[「【\[]+|[」】\]]+$/g, "")
    .replace(/招聘.*$/, "")
    .trim();
  return cleaned.length >= 2 && cleaned.length <= 40 ? cleaned : "";
}

/** 逐个选择器试，命中时返回值与来源，便于诊断「哪条规则起作用」。 */
function firstTextWithSource(selectors, prefix) {
  for (const selector of selectors || []) {
    const value = firstText([selector]);
    if (value) return { value, source: `${prefix}:${selector}` };
  }
  return { value: "", source: "" };
}

function extractWithTrace() {
  const host = location.hostname;
  const rule = SITE_RULES[host] || {};
  const structured = fromJsonLd();

  // JSON-LD 里的 JobPosting 是站点给搜索引擎准备的结构化数据，比手写选择器稳定：
  // 有就优先用，选择器退居兜底（猎聘、部分智联页面都带）。
  let company = { value: "", source: "" };
  let role = { value: "", source: "" };
  let jd = { value: "", source: "" };

  if (structured) {
    if (structured.company && isLikelyCompany(structured.company)) {
      company = { value: structured.company, source: "jsonld" };
    }
    if (structured.role) role = { value: structured.role, source: "jsonld" };
    if (structured.jd && structured.jd.length >= 40) {
      jd = { value: structured.jd, source: "jsonld" };
    }
  }

  if (!company.value) company = pickCompany(rule.company, "site");
  if (!role.value) role = firstTextWithSource(rule.role, "site");
  if (!jd.value) jd = firstTextWithSource(rule.jd, "site");

  if (!company.value) {
    const byTitle = companyFromTitle();
    if (byTitle) company = { value: byTitle, source: "fallback:title" };
  }
  if (!company.value) {
    const byClass = pickCompany(
      ['[class*="company-name"]', '[class*="companyName"]'],
      "fallback",
    );
    if (byClass.value) company = byClass;
  }
  if (!company.value) {
    const byLink = extractCompanyFromLink();
    company = { value: byLink, source: byLink ? "fallback:companyLink" : "" };
  }

  if (!role.value) {
    const meta = metaContent(["og:title", "twitter:title"]);
    if (meta) {
      role = { value: meta, source: "fallback:meta" };
    } else {
      const h1 = firstText(["h1"]);
      role = { value: h1, source: h1 ? "fallback:h1" : "" };
    }
  }
  if (!role.value) {
    const fromTitle = roleFromTitle();
    if (fromTitle) role = { value: fromTitle, source: "fallback:title" };
  }

  // 结构化内容太短时，用「按标题找正文」和正文区域兜底，避免只抓到一句职责标题。
  if (!jd.value || jd.value.length < 120) {
    const byHeading = extractByHeading();
    if (byHeading.length > (jd.value || "").length) {
      jd = { value: byHeading, source: "fallback:heading" };
    }
  }
  if (!jd.value || jd.value.length < 120) {
    const fallback = textOf(document.querySelector("article, main"));
    if (fallback.length > (jd.value || "").length) {
      jd = { value: fallback, source: "fallback:article" };
    }
  }

  return {
    lead: {
      company: clean(company.value).slice(0, 100),
      role: clean(role.value).slice(0, 100),
      // 智联等站点会在正文末尾插「登录查看完整内容」，清掉这行噪声
      jd: clean(jd.value)
        .replace(/登录(后)?查看完整内容/g, "")
        .trim()
        .slice(0, MAX_JD_CHARS),
      url: location.href,
    },
    trace: {
      host,
      hasRule: Boolean(SITE_RULES[host]),
      jsonLd: Boolean(structured),
      sources: { company: company.source, role: role.source, jd: jd.source },
    },
  };
}


/** 页面类型判断：一个页面出现多个职位标题时，通常还在列表页或列表弹层。 */
function pageKindInfo() {
  return {
    cardCount: document.querySelectorAll(".job-name, [class*='job-card']").length,
    isDetailUrl: /\/(job_detail|jobdetail|jobs?\/\d)/.test(location.pathname),
    title: document.title,
  };
}

/**
 * 诊断：不改变页面，只回报「哪条选择器命中、哪些候选存在」。
 * 用户在登录态下点一次，把结果贴回来即可按真实 DOM 精确修正。
 */
/** 诊断用：JSON-LD 里到底解析出了什么（只截断展示，不参与提取）。 */
function structuredPreview() {
  const structured = fromJsonLd();
  if (!structured) return null;
  return {
    company: structured.company,
    role: structured.role,
    jdLength: structured.jd.length,
  };
}

function diagnose() {
  const { lead, trace } = extractWithTrace();
  const rule = SITE_RULES[location.hostname] || {};
  const selectors = [
    ...(rule.role || []),
    ...(rule.company || []),
    ...(rule.jd || []),
    "h1",
    "article",
    "main",
  ].filter((value, index, list) => list.indexOf(value) === index);

  return {
    ok: true,
    url: location.href,
    trace: { ...trace, jsonLdValues: structuredPreview() },
    lead: {
      company: lead.company,
      role: lead.role,
      jdLength: lead.jd.length,
      jdPreview: lead.jd.slice(0, 60),
    },
    selectorHits: selectors.map((selector) => ({
      selector,
      count: document.querySelectorAll(selector).length,
    })),
    pageKind: pageKindInfo(),
    headings: Array.from(document.querySelectorAll("h1, h2"))
      .map((node) => textOf(node).slice(0, 24))
      .filter(Boolean)
      .slice(0, 10),
    textLength: document.body ? document.body.innerText.length : 0,
  };
}

/* ------------------------------ 表单填充 ------------------------------ */

const PROFILE_FIELDS = [
  { key: "name", label: "姓名", match: [/姓名/, /真实姓名/, /^name$/i, /名字/] },
  { key: "phone", label: "手机", match: [/手机/, /电话/, /phone/i, /mobile/i] },
  { key: "email", label: "邮箱", match: [/邮箱/, /邮件/, /e-?mail/i] },
  { key: "city", label: "城市", match: [/期望城市/, /所在城市/, /所在地/, /居住地/, /城市/] },
  { key: "role", label: "应聘岗位", match: [/应聘岗位/, /期望岗位/, /应聘职位/, /岗位/, /职位/] },
  { key: "summary", label: "自我介绍", match: [/自我介绍/, /个人简介/, /个人优势/, /个人评价/] },
];

// 这些字段即使标签匹配也不填：属于敏感信息，交给用户在平台上自己决定。
const SENSITIVE_HINTS = [
  /身份证/,
  /证件号/,
  /银行卡/,
  /密码/,
  /验证码/,
  /passport/i,
  /社保/,
];

function isFillable(element) {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    return false;
  }
  if (element.disabled || element.readOnly) return false;
  if (element instanceof HTMLInputElement) {
    const type = (element.type || "text").toLowerCase();
    if (!["text", "tel", "email", "search", "url", ""].includes(type)) return false;
  }
  const style = element.offsetParent !== null || element.getClientRects().length > 0;
  return style;
}

function hintOf(element) {
  const parts = [
    element.getAttribute("aria-label"),
    element.getAttribute("placeholder"),
    element.getAttribute("name"),
    element.id,
  ];
  const wrappingLabel = element.closest("label");
  if (wrappingLabel) parts.push(wrappingLabel.innerText);
  if (element.id) {
    try {
      const explicit = document.querySelector(`label[for="${CSS.escape(element.id)}"]`);
      if (explicit) parts.push(explicit.innerText);
    } catch {
      // id 里有特殊字符时忽略
    }
  }
  const previous = element.parentElement && element.parentElement.previousElementSibling;
  if (previous) parts.push(previous.innerText);
  return parts.filter(Boolean).join(" ").toLowerCase();
}

function findField(field, used) {
  const candidates = Array.from(document.querySelectorAll("input, textarea"));
  for (const element of candidates) {
    if (used.has(element) || !isFillable(element)) continue;
    if (element.value && element.value.trim()) continue; // 不覆盖用户已填内容
    const hint = hintOf(element);
    if (!hint) continue;
    if (SENSITIVE_HINTS.some((pattern) => pattern.test(hint))) continue;
    if (field.match.some((pattern) => pattern.test(hint))) return element;
  }
  return null;
}

function setNativeValue(element, value) {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  setter?.call(element, value);
  // React / Vue 等框架依赖这些事件同步内部状态
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

function highlight(element) {
  const previous = element.style.outline;
  element.style.outline = "2px solid #2563eb";
  element.style.outlineOffset = "1px";
  window.setTimeout(() => {
    element.style.outline = previous;
    element.style.outlineOffset = "";
  }, 2500);
}

function fillProfile(profile) {
  const used = new Set();
  const filled = [];
  const missing = [];

  for (const field of PROFILE_FIELDS) {
    const value = String(profile[field.key] || "").trim();
    if (!value) continue;
    const element = findField(field, used);
    if (!element) {
      missing.push(field.label);
      continue;
    }
    setNativeValue(element, value);
    highlight(element);
    used.add(element);
    filled.push(field.label);
  }

  if (filled.length === 0) {
    return {
      ok: false,
      error: "没有找到可填充的字段：确认当前页是投递表单，或手动粘贴",
      filled,
      missing,
    };
  }
  return { ok: true, filled, missing };
}

/* ------------------------------ 自动投递 ------------------------------ */

/**
 * 半自动投递：点击投递入口 → 填写档案与打招呼语 →（可选）上传简历附件 → 提交。
 * 只处理当前页面可见的普通表单；遇到登录、验证码、未知必填项时返回 needs_user，
 * 不做绕过，也不会重复点击提交。
 */
const AUTO_APPLY_APPLY_TEXTS = [
  /^立即沟通$/,
  /^立即投递$/,
  /^立即申请$/,
  /^投递简历$/,
  /^申请职位$/,
  /^一键投递$/,
  /^继续沟通$/,
  /^我要投递$/,
  /^立即应聘$/,
  /^申请该职位$/,
  /^投简历$/,
  /^投递$/,
  /^申请$/,
  /^沟通$/,
];
const AUTO_APPLY_SUBMIT_TEXTS = [
  /^确认投递$/,
  /^确认申请$/,
  /^立即投递$/,
  /^投递简历$/,
  /^提交申请$/,
  /^提交简历$/,
  /^发送简历$/,
  /^确认提交$/,
  /^确定投递$/,
  /^投递$/,
  /^提交$/,
  /^确认$/,
  /^发送$/,
  /^发送消息$/,
];
const AUTO_APPLY_IGNORE_BUTTON_TEXTS = [
  /取消/,
  /关闭/,
  /返回/,
  /登录/,
  /注册/,
  /收藏/,
  /分享/,
  /举报/,
];
const AUTO_APPLY_SUCCESS_TEXTS = [
  /投递成功/,
  /已投递/,
  /申请成功/,
  /已申请/,
  /发送成功/,
  /沟通成功/,
  /简历已发送/,
  /投递完成/,
];
const AUTO_APPLY_BLOCK_TEXTS = [
  /拖动滑块/,
  /滑动验证/,
  /安全验证/,
  /请输入验证码/,
  /请先登录/,
  /登录后查看/,
  /登录后继续/,
  /扫码登录/,
  /请完成验证/,
];
const AUTO_APPLY_GREETING_HINTS = [
  /打招呼/,
  /留言/,
  /求职信/,
  /附加说明/,
  /自我介绍/,
  /个人优势/,
  /补充说明/,
  /想对招聘者说/,
  /沟通内容/,
];

const autoApplyDelay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function autoApplyVisible(element) {
  if (!element) return false;
  return element.offsetParent !== null || element.getClientRects().length > 0;
}

function autoApplyLabel(element) {
  const text =
    element instanceof HTMLInputElement
      ? element.value
      : element.innerText ||
        element.textContent ||
        element.getAttribute("aria-label") ||
        element.getAttribute("title") ||
        "";
  return String(text).replace(/\s+/g, "").trim();
}

function autoApplyClickable(scope, patterns, exclude = []) {
  const nodes = Array.from(
    (scope || document).querySelectorAll(
      'button, a, [role="button"], input[type="button"], input[type="submit"]',
    ),
  );
  for (const node of nodes) {
    if (!autoApplyVisible(node)) continue;
    if (node.disabled || node.getAttribute("aria-disabled") === "true") continue;
    const label = autoApplyLabel(node);
    if (!label || label.length > 24) continue;
    if (exclude.some((pattern) => pattern.test(label))) continue;
    if (patterns.some((pattern) => pattern.test(label))) return node;
  }
  return null;
}

function autoApplyScope() {
  const dialogs = Array.from(
    document.querySelectorAll(
      '[role="dialog"], dialog[open], [aria-modal="true"], [class*="dialog"], [class*="modal"], [class*="drawer"]',
    ),
  ).filter(autoApplyVisible);
  return dialogs.length > 0 ? dialogs[dialogs.length - 1] : document;
}

function autoApplyBlocked() {
  const text = String((document.body && document.body.innerText) || "").replace(
    /\s+/g,
    "",
  );
  if (AUTO_APPLY_BLOCK_TEXTS.some((pattern) => pattern.test(text))) {
    return "页面要求登录或验证，已暂停自动投递，请在页面上处理后再试";
  }
  const captcha = Array.from(
    document.querySelectorAll(
      'iframe[src*="captcha"], [class*="captcha"], [id*="captcha"], [class*="slide-verify"]',
    ),
  ).some(autoApplyVisible);
  return captcha ? "页面出现验证码，已暂停自动投递，请手动完成验证" : "";
}

/** 只把命中档案字段 / 打招呼语 / 简历附件的控件当作投递表单，避免把页头搜索框当成表单。 */
function autoApplyRelevantFields(scope) {
  return Array.from((scope || document).querySelectorAll("input, textarea, select")).filter(
    (element) => {
      if (!autoApplyVisible(element) || element.disabled || element.readOnly) return false;
      const type = (element.getAttribute("type") || "").toLowerCase();
      if (["hidden", "submit", "button", "checkbox", "radio", "search"].includes(type)) {
        return false;
      }
      const hint = hintOf(element);
      if (!hint) return false;
      if (SENSITIVE_HINTS.some((pattern) => pattern.test(hint))) return false;
      if (type === "file") {
        return /简历|附件|resume|cv|pdf|doc/i.test(hint);
      }
      return (
        PROFILE_FIELDS.some((field) =>
          field.match.some((pattern) => pattern.test(hint)),
        ) || AUTO_APPLY_GREETING_HINTS.some((pattern) => pattern.test(hint))
      );
    },
  );
}

function autoApplyFindSubmit(scope) {
  const matched = autoApplyClickable(
    scope,
    AUTO_APPLY_SUBMIT_TEXTS,
    AUTO_APPLY_IGNORE_BUTTON_TEXTS,
  );
  if (matched) return matched;
  const native = Array.from(
    (scope || document).querySelectorAll(
      'button[type="submit"], input[type="submit"]',
    ),
  ).find((element) => autoApplyVisible(element) && !element.disabled);
  if (native) return native;
  return scope === document
    ? null
    : autoApplyClickable(
        document,
        AUTO_APPLY_SUBMIT_TEXTS,
        AUTO_APPLY_IGNORE_BUTTON_TEXTS,
      );
}

function autoApplyFieldLabel(element) {
  const wrapping = element.closest("label");
  const label = wrapping ? wrapping.innerText.replace(/\s+/g, " ").trim() : "";
  return String(
    element.getAttribute("aria-label") ||
      element.getAttribute("placeholder") ||
      label ||
      element.name ||
      element.id ||
      "必填项",
  ).slice(0, 24);
}

function autoApplyFill(profile, task, scope) {
  const filled = [];
  const profileResult = fillProfile(profile || {});
  if (profileResult && Array.isArray(profileResult.filled)) {
    filled.push(...profileResult.filled);
  }

  const greeting = String((task && task.greeting) || "").trim();
  if (greeting) {
    const box = Array.from(
      (scope || document).querySelectorAll("textarea, input"),
    ).find((element) => {
      if (!isFillable(element)) return false;
      if (element.value && element.value.trim()) return false;
      const hint = hintOf(element);
      if (!hint || SENSITIVE_HINTS.some((pattern) => pattern.test(hint))) {
        return false;
      }
      return AUTO_APPLY_GREETING_HINTS.some((pattern) => pattern.test(hint));
    });
    if (box) {
      setNativeValue(box, greeting.slice(0, 800));
      highlight(box);
      filled.push("打招呼语");
    }
  }

  const resumeFile = task && task.resumeFile;
  if (resumeFile && resumeFile.base64) {
    try {
      const binary = atob(resumeFile.base64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      const file = new File([bytes], resumeFile.name || "resume.pdf", {
        type: resumeFile.mime || "application/octet-stream",
      });
      const fileInput = Array.from(
        document.querySelectorAll('input[type="file"]'),
      ).find((element) => {
        if (element.disabled) return false;
        const hint = `${element.getAttribute("accept") || ""} ${element.name || ""} ${
          element.id || ""
        } ${hintOf(element)}`;
        if (/头像|照片|photo|avatar/i.test(hint)) return false;
        return /pdf|doc|docx|简历|resume|cv|附件/i.test(hint);
      });
      if (fileInput) {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        fileInput.files = transfer.files;
        fileInput.dispatchEvent(new Event("input", { bubbles: true }));
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
        filled.push(`简历附件：${file.name}`);
      }
    } catch {
      // 附件写入失败时交给必填项检查 / 人工处理
    }
  }

  return { filled };
}

async function autoApplyChat(scope, profile, task, trace, autoSubmit) {
  const sendButton = autoApplyClickable(
    scope,
    [/^发送$/, /^发送消息$/],
    AUTO_APPLY_IGNORE_BUTTON_TEXTS,
  );
  if (!sendButton) return null;
  const box = Array.from(
    scope.querySelectorAll('textarea, [contenteditable="true"]'),
  )
    .filter(autoApplyVisible)
    .pop();
  if (!box) return null;
  const text = String(task.greeting || profile.summary || "").trim();
  if (!text) {
    return {
      status: "needs_user",
      message: "当前是沟通页面，但没有可发送的打招呼语",
    };
  }
  const hint = hintOf(box);
  if (SENSITIVE_HINTS.some((pattern) => pattern.test(hint))) return null;

  if (box instanceof HTMLTextAreaElement) {
    setNativeValue(box, text.slice(0, 500));
    highlight(box);
  } else {
    box.focus();
    box.textContent = text.slice(0, 500);
    box.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text.slice(0, 500),
      }),
    );
    box.dispatchEvent(new Event("change", { bubbles: true }));
    highlight(box);
  }
  trace.push("填写打招呼语");
  if (!autoSubmit) {
    return {
      status: "needs_user",
      message: "已填写打招呼语，未勾选自动提交，请到页面确认后手动发送",
    };
  }
  sendButton.click();
  trace.push(`点击「${autoApplyLabel(sendButton).slice(0, 20)}」发送`);
  await autoApplyDelay(1200);
  const blocked = autoApplyBlocked();
  if (blocked) return { status: "needs_user", message: blocked };
  return { status: "submitted", message: "已发送打招呼消息" };
}

async function autoApply(profile, task) {
  const taskId = String((task && task.taskId) || "");
  const trace = [];
  const filled = [];
  const result = (status, message) => ({
    ok: status === "submitted",
    taskId,
    status,
    message,
    filled: Array.from(new Set(filled)),
    trace,
    url: location.href,
  });
  const phase = task && task.phase === "continue" ? "continue" : "start";
  const autoSubmit = !task || task.autoSubmit !== false;

  await autoApplyDelay(250);
  let blocked = autoApplyBlocked();
  if (blocked) return result("needs_user", blocked);

  let scope = autoApplyScope();
  let fields = autoApplyRelevantFields(scope);
  if (fields.length === 0 && phase === "start") {
    const applyButton =
      autoApplyClickable(scope, AUTO_APPLY_APPLY_TEXTS, AUTO_APPLY_IGNORE_BUTTON_TEXTS) ||
      (scope !== document
        ? autoApplyClickable(document, AUTO_APPLY_APPLY_TEXTS, AUTO_APPLY_IGNORE_BUTTON_TEXTS)
        : null);
    if (applyButton) {
      trace.push(`点击「${autoApplyLabel(applyButton).slice(0, 20)}」`);
      applyButton.click();
      await autoApplyDelay(1000);
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        scope = autoApplyScope();
        fields = autoApplyRelevantFields(scope);
        if (fields.length > 0 || autoApplyBlocked()) break;
        await autoApplyDelay(200);
      }
    }
  }

  blocked = autoApplyBlocked();
  if (blocked) return result("needs_user", blocked);
  scope = autoApplyScope();

  if (autoApplyRelevantFields(scope).length === 0) {
    const chatResult = await autoApplyChat(scope, profile || {}, task || {}, trace, autoSubmit);
    if (chatResult) return result(chatResult.status, chatResult.message);
    return result(
      "needs_user",
      phase === "continue"
        ? "投递页没有可填写的表单，可能已进入结果页或需要手动操作，请到页面确认"
        : "没有找到投递入口或可填写的表单，请在岗位上手动投递",
    );
  }

  const fill = autoApplyFill(profile || {}, task || {}, scope);
  filled.push(...fill.filled);
  const submitButton = autoApplyFindSubmit(scope);
  if (!submitButton) {
    return result("needs_user", "已填写表单，但没有找到提交按钮，请手动提交");
  }
  if (!autoSubmit) {
    return result("needs_user", "已填写表单，未勾选自动提交，请到页面确认后手动提交");
  }

  const requiredMissing = Array.from(
    scope.querySelectorAll("input[required], textarea[required], select[required]"),
  )
    .filter((element) => autoApplyVisible(element) && !element.disabled)
    .filter((element) =>
      element.type === "checkbox" || element.type === "radio"
        ? !element.checked
        : !String(element.value || "").trim(),
    )
    .map((element) => autoApplyFieldLabel(element));
  if (requiredMissing.length > 0) {
    return result(
      "needs_user",
      `还有必填项需要补充：${requiredMissing.slice(0, 4).join("、")}`,
    );
  }

  submitButton.click();
  trace.push(`点击「${autoApplyLabel(submitButton).slice(0, 20)}」提交`);
  await autoApplyDelay(1500);
  blocked = autoApplyBlocked();
  if (blocked) return result("needs_user", blocked);
  const pageText = String((document.body && document.body.innerText) || "").replace(
    /\s+/g,
    "",
  );
  if (AUTO_APPLY_SUCCESS_TEXTS.some((pattern) => pattern.test(pageText))) {
    return result("submitted", "已投递成功");
  }
  const nextScope = autoApplyScope();
  if (autoApplyRelevantFields(nextScope).length === 0 && !autoApplyFindSubmit(nextScope)) {
    return result("submitted", "已提交，投递表单已关闭");
  }
  return result("needs_user", "已点击提交，但没有识别到成功提示，请到页面确认投递结果");
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return false;

  if (message.type === "extract") {
    try {
      const { lead, trace } = extractWithTrace();
      sendResponse({ ok: true, lead, trace, pageKind: pageKindInfo() });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
    return false;
  }

  if (message.type === "diagnose") {
    try {
      sendResponse(diagnose());
    } catch (error) {
      sendResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
    return false;
  }

  if (message.type === "fill") {
    try {
      sendResponse(fillProfile(message.profile || {}));
    } catch (error) {
      sendResponse({
        ok: false,
        error: error && error.message ? error.message : String(error),
      });
    }
    return false;
  }

  if (message.type === "auto-apply-ping") {
    sendResponse({ ok: true, version: "0.3.0" });
    return false;
  }

  if (message.type === "auto-apply") {
    autoApply(message.profile || {}, message.task || {})
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          ok: false,
          taskId: String((message.task && message.task.taskId) || ""),
          status: "failed",
          message: (error && error.message) || String(error),
        });
      });
    return true;
  }

  return false;
});
